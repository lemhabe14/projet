<?php

namespace App\Http\Controllers;

use App\Models\Depense;
use Carbon\CarbonImmutable;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\View\View;

class DepenseController extends Controller
{
    public function index(Request $request): View
    {
        $request->validate(['mois' => ['nullable', 'date_format:Y-m']]);

        $mois = $request->filled('mois')
            ? CarbonImmutable::createFromFormat('Y-m-d', $request->string('mois').'-01')->startOfMonth()
            : CarbonImmutable::today()->startOfMonth();

        $depenses = Depense::with('user:id,name')
            ->whereBetween('date', [$mois->format('Y-m-d'), $mois->endOfMonth()->format('Y-m-d')])
            ->orderByDesc('date')
            ->orderByDesc('id')
            ->get();

        $parCategorie = $depenses->groupBy('categorie')
            ->map(fn ($lot, $code) => [
                'libelle' => __(Depense::CATEGORIES[$code] ?? $code),
                'total' => (int) $lot->sum('montant'),
            ])
            ->sortByDesc('total')
            ->values();

        return view('depenses.index', [
            'mois' => $mois,
            'depenses' => $depenses,
            'parCategorie' => $parCategorie,
            'total' => (int) $depenses->sum('montant'),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'date' => ['required', 'date_format:Y-m-d', 'before_or_equal:today'],
            'categorie' => ['required', Rule::in(array_keys(Depense::CATEGORIES))],
            'libelle' => ['nullable', 'required_if:categorie,autre', 'string', 'max:150'],
            'montant' => ['required', 'integer', 'min:1', 'max:100000000'],
        ], [
            'libelle.required_if' => __('Pour « Autre », précisez de quelle dépense il s\'agit.'),
        ]);

        $depense = Depense::create($data + ['user_id' => $request->user()->id]);

        return redirect()->route('depenses.index', ['mois' => substr($depense->date, 0, 7)])
            ->with('succes', __('Dépense de :montant enregistrée (:categorie).', [
                'montant' => mru($depense->montant),
                'categorie' => $depense->categorie_libelle,
            ]));
    }

    public function destroy(Depense $depense): RedirectResponse
    {
        $depense->delete();

        return redirect()->route('depenses.index', ['mois' => substr($depense->date, 0, 7)])
            ->with('succes', __('Dépense supprimée.'));
    }
}
