<?php

namespace App\Http\Controllers;

use App\Models\Categorie;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\View\View;

class CategorieController extends Controller
{
    public function index(): View
    {
        $categories = Categorie::withCount('produits')->orderBy('nom')->get();

        return view('categories.index', compact('categories'));
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'nom' => ['required', 'string', 'max:100', 'unique:categories,nom'],
        ]);

        Categorie::create($data);

        return back()->with('succes', __('Catégorie ajoutée.'));
    }

    public function update(Request $request, Categorie $categorie): RedirectResponse
    {
        $data = $request->validate([
            'nom' => ['required', 'string', 'max:100', Rule::unique('categories', 'nom')->ignore($categorie)],
        ]);

        $categorie->update($data);

        return back()->with('succes', __('Catégorie renommée.'));
    }

    public function destroy(Categorie $categorie): RedirectResponse
    {
        $categorie->delete(); // les produits restent, sans catégorie

        return back()->with('succes', __('Catégorie supprimée.'));
    }
}
