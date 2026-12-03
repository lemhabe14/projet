<?php

namespace App\Http\Controllers;

use App\Models\Matiere;
use App\Models\MouvementStock;
use App\Models\Production;
use App\Models\Produit;
use App\Models\VenteLigne;
use Carbon\CarbonImmutable;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\View\View;

class ProductionController extends Controller
{
    private const CHAMPS = ['quantite_prevue', 'quantite_produite', 'invendus', 'pertes'];

    public function index(Request $request): View
    {
        $jour = $this->jour($request);
        $date = $jour->format('Y-m-d');

        $productions = Production::where('date', $date)->get()->keyBy('produit_id');
        $vendus = $this->vendus($jour);

        // Produits actifs + produits déjà saisis ce jour-là (même s'ils sont devenus inactifs)
        $produits = Produit::with('categorie:id,nom')
            ->where(fn ($q) => $q->where('actif', true)->orWhereIn('id', $productions->keys()->filter()))
            ->get()
            ->sortBy([fn ($a, $b) => strcmp($a->categorie?->nom ?? 'zzz', $b->categorie?->nom ?? 'zzz'), ['nom', 'asc']]);

        $lignes = $produits->map(function (Produit $produit) use ($productions, $vendus) {
            $p = $productions->get($produit->id);
            $vendu = (int) ($vendus[$produit->id] ?? 0);

            return [
                'produit' => $produit,
                'production' => $p,
                'vendus' => $vendu,
                'ecart' => $p && $p->invendus !== null
                    ? $p->quantite_produite - $vendu - $p->invendus - (int) $p->pertes
                    : null,
            ];
        })->values();

        $saisies = $productions->values();

        return view('production.index', [
            'jour' => $jour,
            'lignes' => $lignes,
            'totaux' => [
                'produite' => (int) $saisies->sum('quantite_produite'),
                'vendus' => (int) $lignes->sum('vendus'),
                'invendus' => (int) $saisies->sum('invendus'),
                'pertes' => (int) $saisies->sum('pertes'),
                'valeur_pertes' => (int) $saisies->sum(fn ($p) => $p->valeur_pertes),
            ],
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $jour = $this->jour($request);
        $date = $jour->format('Y-m-d');

        $data = $request->validate([
            'lignes' => ['array'],
            'lignes.*.quantite_prevue' => ['nullable', 'integer', 'min:0', 'max:100000'],
            'lignes.*.quantite_produite' => ['nullable', 'integer', 'min:0', 'max:100000'],
            'lignes.*.invendus' => ['nullable', 'integer', 'min:0', 'max:100000'],
            'lignes.*.pertes' => ['nullable', 'integer', 'min:0', 'max:100000'],
        ]);

        $lignes = $data['lignes'] ?? [];
        $produits = Produit::with('recette.matiere')->whereIn('id', array_keys($lignes))->get()->keyBy('id');
        $userId = $request->user()->id;
        $utilise = []; // matiere_id => variation totale du stock

        DB::transaction(function () use ($lignes, $produits, $date, $jour, $userId, &$utilise) {
            foreach ($lignes as $produitId => $valeurs) {
                $produit = $produits->get($produitId);
                if (! $produit) {
                    continue;
                }

                $valeurs = collect(self::CHAMPS)->mapWithKeys(fn ($c) => [$c => $valeurs[$c] ?? null]);
                $existante = Production::where('date', $date)->where('produit_id', $produit->id)->first();

                // Ligne vide : rien à garder
                if ($valeurs->filter(fn ($v) => $v !== null)->isEmpty()) {
                    if ($existante) {
                        // les matières retirées pour cette ligne reviennent dans le stock
                        $this->utiliserMatieres($existante, $produit, 0, $jour, $userId, $utilise);
                        $existante->delete();
                    }
                    continue;
                }

                $production = Production::updateOrCreate(
                    ['date' => $date, 'produit_id' => $produit->id],
                    [
                        'nom' => $produit->nom,
                        // le prix est figé à la première saisie de la journée
                        'prix_unitaire' => $existante?->prix_unitaire ?? $produit->prix,
                        'quantite_prevue' => $valeurs['quantite_prevue'],
                        'quantite_produite' => (int) $valeurs['quantite_produite'],
                        'invendus' => $valeurs['invendus'],
                        'pertes' => $valeurs['pertes'],
                    ],
                );

                $this->utiliserMatieres($production, $produit, (int) $valeurs['quantite_produite'], $jour, $userId, $utilise);
            }
        });

        $message = __('Production du :date enregistrée.', ['date' => $jour->format('d/m/Y')]);
        $redirection = redirect()->route('production.index', ['date' => $date]);

        // Résumé du stock utilisé, et alerte si une matière passe sous 0
        $utilise = array_filter($utilise, fn ($v) => abs($v) >= 0.0005);
        if ($utilise) {
            $matieres = Matiere::whereIn('id', array_keys($utilise))->orderBy('nom')->get();
            $message .= ' '.__('Stock : :liste.', ['liste' => $matieres
                ->map(fn ($m) => $m->nom.' '.($utilise[$m->id] > 0 ? '+' : '').qte($utilise[$m->id]).' '.$m->unite)
                ->join(', ')]);

            $negatifs = $matieres->filter(fn ($m) => $m->stock < 0);
            if ($negatifs->isNotEmpty()) {
                $redirection->with('erreur', __("Stock négatif pour :noms : un achat n'a peut-être pas été noté. Faites un inventaire dans Stock.", [
                    'noms' => $negatifs->pluck('nom')->join(', '),
                ]));
            }
        }

        return $redirection->with('succes', $message);
    }

    /**
     * Retire du stock les matières de la recette pour la quantité produite.
     * Si la ligne est modifiée (ou la recette), seule la différence est ajoutée ou retirée :
     * le total retiré pour la ligne vaut toujours « quantité produite × recette ».
     *
     * @param  array<int, float>  $utilise  cumul des variations, par matière
     */
    private function utiliserMatieres(Production $production, Produit $produit, int $quantite, CarbonImmutable $jour, int $userId, array &$utilise): void
    {
        $dejaRetire = MouvementStock::where('production_id', $production->id)
            ->where('type', 'production')
            ->groupBy('matiere_id')
            ->selectRaw('matiere_id, SUM(quantite) as total')
            ->pluck('total', 'matiere_id')
            ->map(fn ($v) => (float) $v);

        $voulu = $produit->recette->mapWithKeys(fn ($r) => [$r->matiere_id => -$quantite * $r->quantite]);
        $note = __('Production du :date : :quantite × :produit', [
            'date' => $jour->format('d/m/Y'),
            'quantite' => $quantite,
            'produit' => $produit->nom,
        ], 'fr'); // les notes du stock restent en français, comme celles des achats

        foreach ($voulu->keys()->merge($dejaRetire->keys())->unique() as $matiereId) {
            $variation = round(($voulu[$matiereId] ?? 0) - ($dejaRetire[$matiereId] ?? 0), 3);
            if (abs($variation) < 0.0005) {
                continue;
            }

            $matiere = Matiere::find($matiereId);
            if (! $matiere) {
                continue; // matière supprimée entre-temps
            }

            $matiere->mouvement('production', $variation, $userId, $note, $production->id);
            $utilise[$matiereId] = ($utilise[$matiereId] ?? 0) + $variation;
        }
    }

    private function jour(Request $request): CarbonImmutable
    {
        $request->validate([
            'date' => ['nullable', 'date_format:Y-m-d', 'before_or_equal:'.CarbonImmutable::tomorrow()->format('Y-m-d')],
        ]);

        return $request->filled('date')
            ? CarbonImmutable::createFromFormat('Y-m-d', $request->string('date'))->startOfDay()
            : CarbonImmutable::today();
    }

    /**
     * Quantités vendues à la caisse ce jour-là, par produit.
     */
    private function vendus(CarbonImmutable $jour): Collection
    {
        return VenteLigne::query()
            ->join('ventes', 'ventes.id', '=', 'vente_lignes.vente_id')
            ->whereBetween('ventes.created_at', [$jour, $jour->endOfDay()])
            ->whereNotNull('vente_lignes.produit_id')
            ->groupBy('vente_lignes.produit_id')
            ->selectRaw('vente_lignes.produit_id as pid, SUM(vente_lignes.quantite) as qte')
            ->pluck('qte', 'pid');
    }
}
