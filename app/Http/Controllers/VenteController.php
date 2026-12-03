<?php

namespace App\Http\Controllers;

use App\Models\Vente;
use Carbon\CarbonImmutable;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\View\View;

class VenteController extends Controller
{
    /**
     * Ventes d'une journée + clôture de caisse (totaux par mode de paiement).
     */
    public function index(Request $request): View
    {
        $request->validate(['date' => ['nullable', 'date_format:Y-m-d']]);

        $jour = $request->filled('date')
            ? CarbonImmutable::createFromFormat('Y-m-d', $request->string('date'))->startOfDay()
            : CarbonImmutable::today();

        $ventes = Vente::withSum('lignes', 'quantite')
            ->with('user:id,name')
            ->whereBetween('created_at', [$jour, $jour->endOfDay()])
            ->latest()
            ->get();

        $parMode = [];
        foreach (Vente::MODES_PAIEMENT as $code => $libelle) {
            $lot = $ventes->where('mode_paiement', $code);
            $parMode[$code] = ['libelle' => __($libelle), 'nombre' => $lot->count(), 'total' => (int) $lot->sum('total')];
        }

        return view('ventes.index', [
            'jour' => $jour,
            'ventes' => $ventes,
            'parMode' => $parMode,
            'total' => (int) $ventes->sum('total'),
        ]);
    }

    public function show(Vente $vente): View
    {
        $vente->load('lignes', 'user:id,name');

        return view('ventes.show', compact('vente'));
    }

    public function destroy(Vente $vente): RedirectResponse
    {
        $date = $vente->created_at->format('Y-m-d');
        $vente->delete();

        return redirect()->route('ventes.index', ['date' => $date])->with('succes', __('Vente n° :id annulée.', ['id' => $vente->id]));
    }
}
