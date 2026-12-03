<?php

namespace App\Http\Controllers;

use App\Models\Matiere;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\View\View;

class MatiereController extends Controller
{
    public function index(): View
    {
        $matieres = Matiere::orderBy('nom')->get();

        return view('stock.index', [
            'matieres' => $matieres,
            'nbAlertes' => $matieres->where('etat', '!=', 'ok')->count(),
        ]);
    }

    public function create(): View
    {
        return view('stock.form', ['matiere' => new Matiere(['unite' => 'kg'])]);
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $this->valider($request);
        $stockInitial = (float) $request->validate([
            'stock_initial' => ['nullable', 'numeric', 'min:0', 'max:9999999'],
        ])['stock_initial'];

        $matiere = Matiere::create($data);
        if ($stockInitial > 0) {
            $matiere->mouvement('inventaire', $stockInitial, $request->user()->id, 'Stock de départ');
        }

        return redirect()->route('stock.index')->with('succes', __(':nom ajouté(e) au stock.', ['nom' => $matiere->nom]));
    }

    public function show(Matiere $matiere): View
    {
        return view('stock.show', [
            'matiere' => $matiere,
            'mouvements' => $matiere->mouvements()->with('user:id,name')->limit(100)->get(),
            'recettes' => $matiere->recettes()->with('produit:id,nom')->get()->sortBy('produit.nom'),
        ]);
    }

    public function edit(Matiere $matiere): View
    {
        return view('stock.form', compact('matiere'));
    }

    public function update(Request $request, Matiere $matiere): RedirectResponse
    {
        $matiere->update($this->valider($request, $matiere));

        return redirect()->route('stock.show', $matiere)->with('succes', __('Matière modifiée.'));
    }

    public function destroy(Matiere $matiere): RedirectResponse
    {
        $matiere->delete();

        return redirect()->route('stock.index')->with('succes', __(':nom supprimé(e) du stock.', ['nom' => $matiere->nom]));
    }

    /**
     * Entrée, sortie ou inventaire.
     */
    public function mouvement(Request $request, Matiere $matiere): RedirectResponse
    {
        $data = $request->validate([
            'type' => ['required', Rule::in(['entree', 'sortie', 'inventaire'])], // « production » : seulement depuis la page Production
            'quantite' => ['required', 'numeric', 'max:9999999', $request->input('type') === 'inventaire' ? 'min:0' : 'gt:0'],
            'note' => ['nullable', 'string', 'max:255'],
        ], [
            'quantite.gt' => __('La quantité doit être plus grande que 0.'),
        ]);

        $matiere->mouvement($data['type'], (float) $data['quantite'], $request->user()->id, $data['note'] ?? null);

        $valeurs = ['quantite' => qte($data['quantite']), 'unite' => $matiere->unite, 'nom' => $matiere->nom];
        $message = match ($data['type']) {
            'entree' => __('Entrée de :quantite :unite de :nom.', $valeurs),
            'sortie' => __('Sortie de :quantite :unite de :nom.', $valeurs),
            'inventaire' => __('Inventaire de :nom : :quantite :unite.', $valeurs),
        };

        return back()->with('succes', $message.' '.__('Stock : :quantite :unite.', ['quantite' => qte($matiere->stock), 'unite' => $matiere->unite]));
    }

    private function valider(Request $request, ?Matiere $matiere = null): array
    {
        return $request->validate([
            'nom' => ['required', 'string', 'max:100', Rule::unique('matieres', 'nom')->ignore($matiere)],
            'unite' => ['required', 'string', 'max:20'],
            'seuil_alerte' => ['nullable', 'numeric', 'min:0', 'max:9999999'],
        ]);
    }
}
