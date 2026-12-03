<?php

namespace App\Http\Controllers;

use App\Models\Categorie;
use App\Models\Produit;
use App\Models\Vente;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Illuminate\View\View;

class CaisseController extends Controller
{
    public function index(): View
    {
        $produits = Produit::actifs()->orderBy('nom')->get(['id', 'nom', 'prix', 'categorie_id']);
        $categories = Categorie::whereIn('id', $produits->pluck('categorie_id')->filter()->unique())
            ->orderBy('nom')
            ->get(['id', 'nom']);

        return view('caisse.index', compact('produits', 'categories'));
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'lignes' => ['required', 'array', 'min:1'],
            'lignes.*.produit_id' => ['required', 'integer'],
            'lignes.*.quantite' => ['required', 'integer', 'min:1', 'max:1000'],
            'mode_paiement' => ['required', Rule::in(array_keys(Vente::MODES_PAIEMENT))],
            'montant_recu' => ['nullable', 'integer', 'min:0'],
        ], [
            'lignes.required' => __('Le panier est vide.'),
        ]);

        // Regrouper les quantités par produit
        $quantites = [];
        foreach ($data['lignes'] as $ligne) {
            $id = (int) $ligne['produit_id'];
            $quantites[$id] = ($quantites[$id] ?? 0) + (int) $ligne['quantite'];
        }

        // Les prix viennent toujours de la base, jamais du navigateur
        $produits = Produit::actifs()->whereIn('id', array_keys($quantites))->get()->keyBy('id');
        if ($produits->count() !== count($quantites)) {
            throw ValidationException::withMessages(['lignes' => __('Un produit du panier n\'est plus disponible. Rechargez la caisse.')]);
        }

        $total = 0;
        foreach ($quantites as $id => $quantite) {
            $total += $produits[$id]->prix * $quantite;
        }

        $montantRecu = null;
        if ($data['mode_paiement'] === 'especes') {
            $montantRecu = $data['montant_recu'] ?? $total; // vide = montant exact
            if ($montantRecu < $total) {
                throw ValidationException::withMessages(['montant_recu' => __('Le montant reçu est inférieur au total (:total).', ['total' => mru($total)])]);
            }
        }

        $vente = DB::transaction(function () use ($request, $data, $total, $montantRecu, $quantites, $produits) {
            $vente = Vente::create([
                'user_id' => $request->user()->id,
                'total' => $total,
                'mode_paiement' => $data['mode_paiement'],
                'montant_recu' => $montantRecu,
            ]);

            foreach ($quantites as $id => $quantite) {
                $produit = $produits[$id];
                $vente->lignes()->create([
                    'produit_id' => $produit->id,
                    'nom' => $produit->nom,
                    'prix_unitaire' => $produit->prix,
                    'quantite' => $quantite,
                    'total' => $produit->prix * $quantite,
                ]);
            }

            return $vente;
        });

        $message = __('Vente enregistrée : :total.', ['total' => mru($vente->total)]);
        if ($vente->monnaie_rendue) {
            $message .= ' '.__('Monnaie à rendre : :monnaie.', ['monnaie' => mru($vente->monnaie_rendue)]);
        }

        return redirect()->route('ventes.show', $vente)->with('succes', $message);
    }
}
