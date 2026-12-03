<?php

namespace App\Http\Controllers;

use App\Models\Fournisseur;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\View\View;

class FournisseurController extends Controller
{
    public function index(): View
    {
        $fournisseurs = Fournisseur::withCount('achats')
            ->withSum('achats as total_achats', 'total')
            ->withSum('paiements as total_paye', 'paiements_achat.montant')
            ->orderBy('nom')
            ->get();

        return view('fournisseurs.index', compact('fournisseurs'));
    }

    public function store(Request $request): RedirectResponse
    {
        Fournisseur::create($this->valider($request));

        return back()->with('succes', 'Fournisseur ajouté.');
    }

    public function edit(Fournisseur $fournisseur): View
    {
        return view('fournisseurs.edit', compact('fournisseur'));
    }

    public function update(Request $request, Fournisseur $fournisseur): RedirectResponse
    {
        $fournisseur->update($this->valider($request, $fournisseur));

        return redirect()->route('fournisseurs.index')->with('succes', 'Fournisseur modifié.');
    }

    public function destroy(Fournisseur $fournisseur): RedirectResponse
    {
        if ($fournisseur->achats()->exists()) {
            return back()->with('erreur', 'Impossible de supprimer '.$fournisseur->nom.' : il a des achats enregistrés.');
        }

        $fournisseur->delete();

        return redirect()->route('fournisseurs.index')->with('succes', 'Fournisseur supprimé.');
    }

    private function valider(Request $request, ?Fournisseur $fournisseur = null): array
    {
        return $request->validate([
            'nom' => ['required', 'string', 'max:100', Rule::unique('fournisseurs', 'nom')->ignore($fournisseur)],
            'telephone' => ['nullable', 'string', 'max:30'],
            'note' => ['nullable', 'string', 'max:255'],
        ]);
    }
}
