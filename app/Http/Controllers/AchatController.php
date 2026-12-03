<?php

namespace App\Http\Controllers;

use App\Models\Achat;
use App\Models\Fournisseur;
use App\Models\Matiere;
use Carbon\CarbonImmutable;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Illuminate\View\View;

class AchatController extends Controller
{
    public function index(Request $request): View
    {
        $fournisseur = $request->filled('fournisseur') ? Fournisseur::find($request->integer('fournisseur')) : null;
        $nonPayes = $request->boolean('non_payes');

        $achats = Achat::with('fournisseur:id,nom')
            ->avecPaye()
            ->when($fournisseur, fn ($q) => $q->where('fournisseur_id', $fournisseur->id))
            ->when($nonPayes, fn ($q) => $q->nonSoldes())
            ->orderByDesc('date')
            ->orderByDesc('id')
            ->limit(200)
            ->get();

        $debutMois = CarbonImmutable::today()->startOfMonth()->format('Y-m-d');

        return view('achats.index', [
            'achats' => $achats,
            'fournisseur' => $fournisseur,
            'nonPayes' => $nonPayes,
            'fournisseurs' => Fournisseur::orderBy('nom')->get(['id', 'nom']),
            'achatsMois' => (int) Achat::where('date', '>=', $debutMois)
                ->when($fournisseur, fn ($q) => $q->where('fournisseur_id', $fournisseur->id))
                ->sum('total'),
            'resteDu' => Achat::resteDuTotal($fournisseur?->id),
        ]);
    }

    public function create(Request $request): View
    {
        return view('achats.create', [
            'fournisseurs' => Fournisseur::orderBy('nom')->get(['id', 'nom']),
            'matieres' => Matiere::orderBy('nom')->get(['id', 'nom', 'unite']),
            'fournisseurChoisi' => $request->integer('fournisseur') ?: null,
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'fournisseur_id' => ['nullable', 'required_without:nouveau_fournisseur', 'exists:fournisseurs,id'],
            'nouveau_fournisseur' => ['nullable', 'required_without:fournisseur_id', 'string', 'max:100'],
            'date' => ['required', 'date_format:Y-m-d', 'before_or_equal:today'],
            'note' => ['nullable', 'string', 'max:255'],
            'lignes' => ['required', 'array', 'min:1'],
            'lignes.*.matiere_id' => ['nullable', 'exists:matieres,id'],
            'lignes.*.designation' => ['nullable', 'required_without:lignes.*.matiere_id', 'string', 'max:150'],
            'lignes.*.quantite' => ['nullable', 'required_with:lignes.*.matiere_id', 'numeric', 'gt:0', 'max:9999999'],
            'lignes.*.montant' => ['required', 'integer', 'min:0', 'max:100000000'],
            'paye_maintenant' => ['nullable', 'integer', 'min:0'],
        ], [
            'fournisseur_id.required_without' => __('Choisissez un fournisseur ou tapez le nom d\'un nouveau fournisseur.'),
            'nouveau_fournisseur.required_without' => __('Choisissez un fournisseur ou tapez le nom d\'un nouveau fournisseur.'),
            'lignes.required' => __('Ajoutez au moins une ligne.'),
            'lignes.*.designation.required_without' => __('Chaque ligne a besoin d\'une matière ou d\'une désignation.'),
            'lignes.*.quantite.required_with' => __('Indiquez la quantité achetée pour chaque matière (elle entre dans le stock).'),
            'lignes.*.montant.required' => __('Indiquez le montant de chaque ligne.'),
        ]);

        $total = array_sum(array_map(fn ($l) => (int) $l['montant'], $data['lignes']));
        $payeMaintenant = (int) ($data['paye_maintenant'] ?? 0);
        if ($payeMaintenant > $total) {
            throw ValidationException::withMessages(['paye_maintenant' => __('Le montant payé (:paye) dépasse le total de l\'achat (:total).', [
                'paye' => mru($payeMaintenant),
                'total' => mru($total),
            ])]);
        }

        $userId = $request->user()->id;

        $achat = DB::transaction(function () use ($data, $total, $payeMaintenant, $userId) {
            $fournisseur = ! empty($data['fournisseur_id'])
                ? Fournisseur::findOrFail($data['fournisseur_id'])
                : Fournisseur::firstOrCreate(['nom' => trim($data['nouveau_fournisseur'])]);

            $achat = Achat::create([
                'fournisseur_id' => $fournisseur->id,
                'user_id' => $userId,
                'date' => $data['date'],
                'total' => $total,
                'note' => $data['note'] ?? null,
            ]);

            $matieres = Matiere::whereIn('id', array_filter(array_column($data['lignes'], 'matiere_id')))->get()->keyBy('id');

            foreach ($data['lignes'] as $ligne) {
                $matiere = ! empty($ligne['matiere_id']) ? $matieres[$ligne['matiere_id']] : null;

                $achat->lignes()->create([
                    'matiere_id' => $matiere?->id,
                    'designation' => $matiere?->nom ?? trim($ligne['designation']),
                    'quantite' => isset($ligne['quantite']) && $ligne['quantite'] !== '' ? (float) $ligne['quantite'] : null,
                    'montant' => (int) $ligne['montant'],
                ]);

                // La matière achetée entre dans le stock
                if ($matiere) {
                    $matiere->mouvement('entree', (float) $ligne['quantite'], $userId, 'Achat n° '.$achat->id.' – '.$fournisseur->nom);
                }
            }

            if ($payeMaintenant > 0) {
                $achat->paiements()->create(['user_id' => $userId, 'date' => $data['date'], 'montant' => $payeMaintenant]);
            }

            return $achat;
        });

        $reste = $total - $payeMaintenant;

        return redirect()->route('achats.show', $achat)->with('succes',
            __('Achat enregistré : :total.', ['total' => mru($total)]).' '
            .($reste > 0 ? __('Reste à payer : :reste.', ['reste' => mru($reste)]) : __('Payé en entier.')));
    }

    public function show(Achat $achat): View
    {
        $achat->load('fournisseur', 'lignes.matiere:id,unite', 'paiements.user:id,name', 'user:id,name');

        return view('achats.show', compact('achat'));
    }

    public function payer(Request $request, Achat $achat): RedirectResponse
    {
        $reste = $achat->reste;

        $data = $request->validate([
            'montant' => ['required', 'integer', 'min:1', 'max:'.max(1, $reste)],
            'date' => ['required', 'date_format:Y-m-d', 'before_or_equal:today'],
        ], [
            'montant.max' => __('Le paiement dépasse le reste à payer (:reste).', ['reste' => mru($reste)]),
        ]);

        if ($reste <= 0) {
            return back()->with('erreur', __('Cet achat est déjà payé en entier.'));
        }

        $achat->paiements()->create($data + ['user_id' => $request->user()->id]);

        $nouveauReste = $reste - (int) $data['montant'];

        return back()->with('succes', __('Paiement de :montant enregistré.', ['montant' => mru((int) $data['montant'])]).' '
            .($nouveauReste > 0 ? __('Reste à payer : :reste.', ['reste' => mru($nouveauReste)]) : __('Achat payé en entier.')));
    }

    public function destroy(Request $request, Achat $achat): RedirectResponse
    {
        $achat->load('lignes.matiere', 'fournisseur');

        DB::transaction(function () use ($achat, $request) {
            // On retire du stock ce que l'achat y avait ajouté
            foreach ($achat->lignes as $ligne) {
                if ($ligne->matiere && $ligne->quantite) {
                    $ligne->matiere->mouvement('sortie', $ligne->quantite, $request->user()->id, 'Annulation de l\'achat n° '.$achat->id);
                }
            }

            $achat->delete();
        });

        return redirect()->route('achats.index')->with('succes', __('Achat n° :id supprimé, stock corrigé.', ['id' => $achat->id]));
    }
}
