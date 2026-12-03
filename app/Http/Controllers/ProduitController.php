<?php

namespace App\Http\Controllers;

use App\Models\Categorie;
use App\Models\Matiere;
use App\Models\Produit;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\View\View;

class ProduitController extends Controller
{
    public function index(Request $request): View
    {
        $produits = Produit::with('categorie')
            ->withCount('recette')
            ->when($request->filled('categorie'), fn ($q) => $q->where('categorie_id', $request->integer('categorie')))
            ->when($request->filled('q'), fn ($q) => $q->where('nom', 'like', '%'.$request->string('q').'%'))
            ->orderByDesc('actif')
            ->orderBy('nom')
            ->get();

        $categories = Categorie::orderBy('nom')->get();

        return view('produits.index', compact('produits', 'categories'));
    }

    public function create(): View
    {
        return $this->formulaire(new Produit(['actif' => true]));
    }

    public function store(Request $request): RedirectResponse
    {
        [$data, $recette] = $this->valider($request);

        DB::transaction(function () use ($data, $recette) {
            $produit = Produit::create($data);
            $produit->recette()->createMany($recette);
        });

        return redirect()->route('produits.index')->with('succes', __('Produit ajouté.'));
    }

    public function edit(Produit $produit): View
    {
        return $this->formulaire($produit->load('recette'));
    }

    public function update(Request $request, Produit $produit): RedirectResponse
    {
        [$data, $recette] = $this->valider($request);

        DB::transaction(function () use ($produit, $data, $recette) {
            $produit->update($data);
            $produit->recette()->delete();
            $produit->recette()->createMany($recette);
        });

        return redirect()->route('produits.index')->with('succes', __('Produit modifié.'));
    }

    public function destroy(Produit $produit): RedirectResponse
    {
        $produit->delete(); // les anciennes ventes gardent le nom et le prix

        return redirect()->route('produits.index')->with('succes', __('Produit supprimé.'));
    }

    private function formulaire(Produit $produit): View
    {
        return view('produits.form', [
            'produit' => $produit,
            'categories' => Categorie::orderBy('nom')->get(),
            'matieres' => Matiere::orderBy('nom')->get(['id', 'nom', 'unite']),
        ]);
    }

    /**
     * @return array{0: array, 1: array<int, array{matiere_id: int, quantite: float}>} le produit et sa recette
     */
    private function valider(Request $request): array
    {
        // Les lignes de recette sans matière sont ignorées
        $request->merge(['recette' => collect($request->input('recette', []))
            ->filter(fn ($l) => is_array($l) && filled($l['matiere_id'] ?? null))
            ->values()->all()]);

        $data = $request->validate([
            'nom' => ['required', 'string', 'max:100'],
            'categorie_id' => ['nullable', 'exists:categories,id'],
            'prix' => ['required', 'integer', 'min:0', 'max:10000000'],
            'recette' => ['array', 'max:30'],
            'recette.*.matiere_id' => ['required', 'integer', 'distinct', 'exists:matieres,id'],
            'recette.*.quantite' => ['required', 'numeric', 'gt:0', 'max:100000'],
        ], [
            'recette.*.matiere_id.distinct' => __('Une matière est en double dans la recette.'),
            'recette.*.quantite.required' => __('Indiquez la quantité de chaque matière de la recette.'),
            'recette.*.quantite.gt' => __('La quantité doit être plus grande que 0.'),
        ]);

        $recette = collect($data['recette'] ?? [])
            ->map(fn ($l) => ['matiere_id' => (int) $l['matiere_id'], 'quantite' => round((float) $l['quantite'], 3)])
            ->all();
        unset($data['recette']);
        $data['actif'] = $request->boolean('actif');

        return [$data, $recette];
    }
}
