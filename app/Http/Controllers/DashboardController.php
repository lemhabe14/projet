<?php

namespace App\Http\Controllers;

use App\Models\Matiere;
use App\Models\Production;
use App\Models\Produit;
use App\Models\Vente;
use App\Models\VenteLigne;
use Carbon\CarbonImmutable;
use Illuminate\View\View;

class DashboardController extends Controller
{
    public function __invoke(): View
    {
        $aujourdhui = CarbonImmutable::today();
        $hier = $aujourdhui->subDay();
        $debutSemaine = $aujourdhui->startOfWeek(); // lundi
        $debutMois = $aujourdhui->startOfMonth();

        $ventesJour = Vente::where('created_at', '>=', $aujourdhui)->get(['total', 'mode_paiement']);
        $caJour = (int) $ventesJour->sum('total');
        $nbJour = $ventesJour->count();
        $caHier = (int) Vente::whereBetween('created_at', [$hier, $aujourdhui])->sum('total');

        // 7 derniers jours (aujourd'hui inclus), regroupés en PHP pour rester compatible avec toutes les bases
        $debut7 = $aujourdhui->subDays(6);
        $ventes7 = Vente::where('created_at', '>=', $debut7)->get(['total', 'created_at'])
            ->groupBy(fn ($v) => $v->created_at->format('Y-m-d'));
        $jours = [];
        for ($d = $debut7; $d <= $aujourdhui; $d = $d->addDay()) {
            $lot = $ventes7->get($d->format('Y-m-d'), collect());
            $jours[] = [
                'date' => $d,
                'court' => $d->isSameDay($aujourdhui) ? "Auj." : $d->isoFormat('ddd D'),
                'long' => $d->isoFormat('dddd D MMMM'),
                'total' => (int) $lot->sum('total'),
                'nombre' => $lot->count(),
            ];
        }

        $meilleures = VenteLigne::query()
            ->join('ventes', 'ventes.id', '=', 'vente_lignes.vente_id')
            ->where('ventes.created_at', '>=', $debutMois)
            ->selectRaw('vente_lignes.nom, SUM(vente_lignes.quantite) as quantite, SUM(vente_lignes.total) as montant')
            ->groupBy('vente_lignes.nom')
            ->orderByDesc('quantite')
            ->limit(5)
            ->get();

        $paiements = [];
        foreach (Vente::MODES_PAIEMENT as $code => $libelle) {
            $lot = $ventesJour->where('mode_paiement', $code);
            if ($lot->isNotEmpty()) {
                $paiements[] = ['libelle' => $libelle, 'total' => (int) $lot->sum('total'), 'nombre' => $lot->count()];
            }
        }

        // Production du jour et pertes du mois
        $productionJour = Production::where('date', $aujourdhui->format('Y-m-d'))->get();
        $pertesMois = Production::where('date', '>=', $debutMois->format('Y-m-d'))
            ->where('date', '<=', $aujourdhui->format('Y-m-d'))
            ->where('pertes', '>', 0)
            ->get()
            ->groupBy('nom')
            ->map(fn ($lot, $nom) => [
                'nom' => $nom,
                'quantite' => (int) $lot->sum('pertes'),
                'valeur' => (int) $lot->sum(fn ($p) => $p->valeur_pertes),
            ])
            ->sortByDesc('valeur')
            ->values();

        $alertesStock = Matiere::enAlerte()->orderBy('stock')->get();

        return view('dashboard', [
            'alertesStock' => $alertesStock,
            'production' => [
                'saisie' => $productionJour->isNotEmpty(),
                'produite' => (int) $productionJour->sum('quantite_produite'),
                'invendus' => (int) $productionJour->sum('invendus'),
                'pertes' => (int) $productionJour->sum(fn ($p) => $p->valeur_pertes),
            ],
            'pertesMois' => $pertesMois->take(5),
            'totalPertesMois' => (int) $pertesMois->sum('valeur'),
            'caJour' => $caJour,
            'nbJour' => $nbJour,
            'panierMoyen' => $nbJour ? intdiv($caJour, $nbJour) : 0,
            'caHier' => $caHier,
            'caSemaine' => (int) Vente::where('created_at', '>=', $debutSemaine)->sum('total'),
            'caMois' => (int) Vente::where('created_at', '>=', $debutMois)->sum('total'),
            'jours' => $jours,
            'maxJour' => max(array_column($jours, 'total')) ?: 1,
            'meilleures' => $meilleures,
            'paiements' => $paiements,
            'dernieres' => Vente::withSum('lignes', 'quantite')->latest()->limit(5)->get(),
            'nbProduits' => Produit::actifs()->count(),
            'mois' => $aujourdhui->isoFormat('MMMM YYYY'),
        ]);
    }
}
