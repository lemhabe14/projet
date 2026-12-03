<?php

namespace App\Http\Controllers;

use App\Models\Commande;
use App\Models\Vente;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Illuminate\View\View;

class CommandeController extends Controller
{
    public const VUES = [
        'en_cours' => 'À préparer et prêtes',
        'retiree' => 'Retirées',
        'annulee' => 'Annulées',
    ];

    public function index(Request $request): View
    {
        $vue = array_key_exists($request->query('vue'), self::VUES) ? $request->query('vue') : 'en_cours';

        $commandes = Commande::withSum('ventes as paye', 'total')
            ->when($vue === 'en_cours', fn ($q) => $q->enCours()->orderBy('date_retrait')->orderBy('heure_retrait'))
            ->when($vue !== 'en_cours', fn ($q) => $q->where('statut', $vue)->orderByDesc('date_retrait')->limit(200))
            ->get();

        return view('commandes.index', [
            'commandes' => $commandes,
            'vue' => $vue,
            'nbEnCours' => Commande::enCours()->count(),
        ]);
    }

    public function create(): View
    {
        return view('commandes.form', ['commande' => new Commande(['date_retrait' => now()->addDay()->format('Y-m-d')])]);
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $this->valider($request, nouvelle: true);
        $acompte = (int) ($data['acompte'] ?? 0);

        if ($acompte > $data['prix']) {
            throw ValidationException::withMessages(['acompte' => 'L\'acompte ne peut pas dépasser le prix ('.mru($data['prix']).').']);
        }
        if ($acompte > 0 && empty($data['mode_paiement'])) {
            throw ValidationException::withMessages(['mode_paiement' => 'Choisissez comment l\'acompte est payé.']);
        }

        $commande = DB::transaction(function () use ($data, $acompte, $request) {
            $commande = Commande::create(collect($data)->except(['acompte', 'mode_paiement'])->all() + [
                'user_id' => $request->user()->id,
                'statut' => 'a_preparer',
            ]);

            if ($acompte > 0) {
                $commande->encaisser($acompte, $data['mode_paiement'], $request->user()->id, 'Acompte');
            }

            return $commande;
        });

        return redirect()->route('commandes.show', $commande)->with('succes', 'Commande n° '.$commande->id.' enregistrée.'
            .($acompte > 0 ? ' Acompte de '.mru($acompte).' encaissé.' : ''));
    }

    public function show(Commande $commande): View
    {
        $commande->load('ventes', 'user:id,name');

        return view('commandes.show', compact('commande'));
    }

    public function edit(Commande $commande): View|RedirectResponse
    {
        if (! $commande->est_en_cours) {
            return redirect()->route('commandes.show', $commande)->with('erreur', 'Une commande retirée ou annulée ne peut plus être modifiée.');
        }

        return view('commandes.form', compact('commande'));
    }

    public function update(Request $request, Commande $commande): RedirectResponse
    {
        if (! $commande->est_en_cours) {
            return redirect()->route('commandes.show', $commande)->with('erreur', 'Une commande retirée ou annulée ne peut plus être modifiée.');
        }

        $data = $this->valider($request, nouvelle: false);
        if ($data['prix'] < $commande->paye) {
            throw ValidationException::withMessages(['prix' => 'Le prix ne peut pas être plus bas que ce qui est déjà payé ('.mru($commande->paye).').']);
        }

        $commande->update($data);

        return redirect()->route('commandes.show', $commande)->with('succes', 'Commande modifiée.');
    }

    public function prete(Commande $commande): RedirectResponse
    {
        if ($commande->statut !== 'a_preparer') {
            return back()->with('erreur', 'Cette commande n\'est pas « à préparer ».');
        }

        $commande->update(['statut' => 'prete']);

        return back()->with('succes', 'Commande n° '.$commande->id.' prête.'.($commande->telephone ? ' Vous pouvez appeler le client au '.$commande->telephone.'.' : ''));
    }

    /**
     * Le client vient chercher sa commande : on encaisse le reste.
     */
    public function retrait(Request $request, Commande $commande): RedirectResponse
    {
        if (! $commande->est_en_cours) {
            return back()->with('erreur', 'Cette commande est déjà retirée ou annulée.');
        }

        $reste = $commande->reste;
        $data = $request->validate([
            'mode_paiement' => [$reste > 0 ? 'required' : 'nullable', Rule::in(array_keys(Vente::MODES_PAIEMENT))],
        ]);

        DB::transaction(function () use ($commande, $reste, $data, $request) {
            if ($reste > 0) {
                $commande->encaisser($reste, $data['mode_paiement'], $request->user()->id, 'Solde');
            }
            $commande->update(['statut' => 'retiree']);
        });

        return back()->with('succes', 'Commande n° '.$commande->id.' retirée par '.$commande->client.'.'
            .($reste > 0 ? ' Solde de '.mru($reste).' encaissé.' : ''));
    }

    public function annuler(Commande $commande): RedirectResponse
    {
        if (! $commande->est_en_cours) {
            return back()->with('erreur', 'Cette commande est déjà retirée ou annulée.');
        }

        $commande->update(['statut' => 'annulee']);

        $paye = $commande->paye;

        return back()->with('succes', 'Commande n° '.$commande->id.' annulée.'
            .($paye > 0 ? ' L\'acompte de '.mru($paye).' reste encaissé. Si vous le rendez au client, annulez la vente correspondante (voir « Paiements »).' : ''));
    }

    private function valider(Request $request, bool $nouvelle): array
    {
        return $request->validate([
            'client' => ['required', 'string', 'max:100'],
            'telephone' => ['nullable', 'string', 'max:30'],
            'date_retrait' => ['required', 'date_format:Y-m-d', ...($nouvelle ? ['after_or_equal:today'] : [])],
            'heure_retrait' => ['nullable', 'date_format:H:i'],
            'description' => ['required', 'string', 'max:2000'],
            'prix' => ['required', 'integer', 'min:1', 'max:100000000'],
            ...($nouvelle ? [
                'acompte' => ['nullable', 'integer', 'min:0'],
                'mode_paiement' => ['nullable', Rule::in(array_keys(Vente::MODES_PAIEMENT))],
            ] : []),
        ], [
            'date_retrait.after_or_equal' => 'La date de retrait ne peut pas être passée.',
        ]);
    }
}
