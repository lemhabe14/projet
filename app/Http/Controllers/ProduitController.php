<?php

namespace App\Http\Controllers;

use App\Models\Categorie;
use App\Models\Produit;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\View\View;

class ProduitController extends Controller
{
    public function index(Request $request): View
    {
        $produits = Produit::with('categorie')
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
        return view('produits.form', [
            'produit' => new Produit(['actif' => true]),
            'categories' => Categorie::orderBy('nom')->get(),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        Produit::create($this->valider($request));

        return redirect()->route('produits.index')->with('succes', __('Produit ajouté.'));
    }

    public function edit(Produit $produit): View
    {
        return view('produits.form', [
            'produit' => $produit,
            'categories' => Categorie::orderBy('nom')->get(),
        ]);
    }

    public function update(Request $request, Produit $produit): RedirectResponse
    {
        $produit->update($this->valider($request));

        return redirect()->route('produits.index')->with('succes', __('Produit modifié.'));
    }

    public function destroy(Produit $produit): RedirectResponse
    {
        $produit->delete(); // les anciennes ventes gardent le nom et le prix

        return redirect()->route('produits.index')->with('succes', __('Produit supprimé.'));
    }

    private function valider(Request $request): array
    {
        $data = $request->validate([
            'nom' => ['required', 'string', 'max:100'],
            'categorie_id' => ['nullable', 'exists:categories,id'],
            'prix' => ['required', 'integer', 'min:0', 'max:10000000'],
        ]);

        $data['actif'] = $request->boolean('actif');

        return $data;
    }
}
