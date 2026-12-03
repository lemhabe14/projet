@extends('layouts.app')

@section('title', __('Commande n° :id', ['id' => $commande->id]))

@section('content')
    <div class="entete">
        <div>
            <h1>{{ __('Commande n° :id', ['id' => $commande->id]) }} · {{ $commande->client }}</h1>
            <p>
                <a href="{{ route('commandes.index') }}">{{ __('← Retour aux commandes') }}</a>
                · {{ __('prise le :date', ['date' => $commande->created_at->format('d/m/Y')]) }}@if ($commande->user) {{ __('par :nom', ['nom' => $commande->user->name]) }}@endif
            </p>
        </div>
        @if ($commande->est_en_cours)
            <a href="{{ route('commandes.edit', $commande) }}" class="btn btn-2">{{ __('Modifier') }}</a>
        @endif
    </div>

    @if ($errors->any())
        <div class="flash erreur">{{ $errors->first() }}</div>
    @endif

    <div class="grille g-4">
        <div class="card tuile">
            <div class="label">{{ __('Retrait') }}</div>
            <div class="valeur" style="font-size: 1.3rem;">@include('commandes._quand')</div>
            <div class="detail">{{ ucfirst($commande->date_retrait_carbon->isoFormat('dddd D MMMM YYYY')) }}</div>
        </div>
        <div class="card tuile">
            <div class="label">{{ __('Prix') }}</div>
            <div class="valeur">{{ mru($commande->prix) }}</div>
            <div class="detail">{{ __('Payé : :montant', ['montant' => mru($commande->paye)]) }}</div>
        </div>
        <div class="card tuile">
            <div class="label">{{ __('Reste à payer') }}</div>
            <div class="valeur">{{ mru($commande->statut === 'annulee' ? 0 : $commande->reste) }}</div>
        </div>
        <div class="card tuile">
            <div class="label">{{ __('État') }}</div>
            <div class="valeur" style="font-size: 1.1rem;">@include('commandes._statut')</div>
        </div>
    </div>

    <div class="grille g-2 mt" style="align-items: start;">
        <div class="card">
            <h2>{{ __('Commande') }}</h2>
            <p style="white-space: pre-line; margin-top: 0;">{{ $commande->description }}</p>
            <p class="muted" style="margin-bottom: 0;">
                {{ __('Client : :client', ['client' => $commande->client]) }}
                @if ($commande->telephone) · {{ __('Tél.') }} <a href="tel:{{ preg_replace('/[^0-9+]/', '', $commande->telephone) }}">{{ $commande->telephone }}</a> @endif
            </p>

            <h2 class="mt">{{ __('Paiements') }}</h2>
            @if ($commande->ventes->isEmpty())
                <p class="muted">{{ __("Aucun paiement pour l'instant.") }}</p>
            @else
                <table>
                    <tbody>
                        @foreach ($commande->ventes as $vente)
                            <tr>
                                <td>{{ $vente->created_at->format('d/m/Y H:i') }}</td>
                                <td class="muted">{{ $vente->mode_paiement_libelle }}</td>
                                <td class="right nowrap">{{ mru($vente->total) }}</td>
                                <td class="right"><a href="{{ route('ventes.show', $vente) }}" class="btn btn-2 btn-sm">{{ __('Ticket') }}</a></td>
                            </tr>
                        @endforeach
                    </tbody>
                </table>
            @endif
        </div>

        @if ($commande->est_en_cours)
            <div class="card">
                <h2>{{ __('Actions') }}</h2>

                @if ($commande->statut === 'a_preparer')
                    <form method="POST" action="{{ route('commandes.prete', $commande) }}">
                        @csrf
                        <button class="btn btn-2">✓ {{ __('La commande est prête') }}</button>
                    </form>
                @endif

                <form method="POST" action="{{ route('commandes.retrait', $commande) }}" class="mt">
                    @csrf
                    <h3 style="margin: 0 0 8px; font-size: 1rem;">{{ __('Le client vient la chercher') }}</h3>
                    @if ($commande->reste > 0)
                        <p style="margin-top: 0;">{{ __('Encaisser le reste :') }} <strong>{{ mru($commande->reste) }}</strong></p>
                        <div class="modes">
                            @foreach (\App\Models\Vente::MODES_PAIEMENT as $code => $libelle)
                                <label><input type="radio" name="mode_paiement" value="{{ $code }}" @checked($code === 'especes')> <span>{{ __($libelle) }}</span></label>
                            @endforeach
                        </div>
                    @else
                        <p class="muted" style="margin-top: 0;">{{ __('Tout est déjà payé.') }}</p>
                    @endif
                    <button class="btn mt">{{ $commande->reste > 0 ? __('Encaisser et marquer retirée') : __('Marquer retirée') }}</button>
                </form>

                <form method="POST" action="{{ route('commandes.annuler', $commande) }}" class="mt"
                      onsubmit="return confirm(@js(__('Annuler la commande n° :id de :client ?', ['id' => $commande->id, 'client' => $commande->client])))">
                    @csrf
                    <button class="btn btn-danger btn-sm">{{ __('Annuler la commande') }}</button>
                </form>
            </div>
        @endif
    </div>
@endsection
