<?php

namespace App\Http\Controllers;

use App\Models\Matiere;
use App\Models\MouvementStock;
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

        return redirect()->route('stock.index')->with('succes', $matiere->nom.' ajouté(e) au stock.');
    }

    public function show(Matiere $matiere): View
    {
        return view('stock.show', [
            'matiere' => $matiere,
            'mouvements' => $matiere->mouvements()->with('user:id,name')->limit(100)->get(),
        ]);
    }

    public function edit(Matiere $matiere): View
    {
        return view('stock.form', compact('matiere'));
    }

    public function update(Request $request, Matiere $matiere): RedirectResponse
    {
        $matiere->update($this->valider($request, $matiere));

        return redirect()->route('stock.show', $matiere)->with('succes', 'Matière modifiée.');
    }

    public function destroy(Matiere $matiere): RedirectResponse
    {
        $matiere->delete();

        return redirect()->route('stock.index')->with('succes', $matiere->nom.' supprimé(e) du stock.');
    }

    /**
     * Entrée, sortie ou inventaire.
     */
    public function mouvement(Request $request, Matiere $matiere): RedirectResponse
    {
        $data = $request->validate([
            'type' => ['required', Rule::in(array_keys(MouvementStock::TYPES))],
            'quantite' => ['required', 'numeric', 'max:9999999', $request->input('type') === 'inventaire' ? 'min:0' : 'gt:0'],
            'note' => ['nullable', 'string', 'max:255'],
        ], [
            'quantite.gt' => 'La quantité doit être plus grande que 0.',
        ]);

        $matiere->mouvement($data['type'], (float) $data['quantite'], $request->user()->id, $data['note'] ?? null);

        $message = match ($data['type']) {
            'entree' => 'Entrée de '.qte($data['quantite']).' '.$matiere->unite.' de '.$matiere->nom.'.',
            'sortie' => 'Sortie de '.qte($data['quantite']).' '.$matiere->unite.' de '.$matiere->nom.'.',
            'inventaire' => 'Inventaire de '.$matiere->nom.' : '.qte($data['quantite']).' '.$matiere->unite.'.',
        };

        return back()->with('succes', $message.' Stock : '.qte($matiere->stock).' '.$matiere->unite.'.');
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
