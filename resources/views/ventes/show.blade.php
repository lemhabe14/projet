@extends('layouts.app')

@section('title', __('Ticket n° :id', ['id' => $vente->id]))

@section('content')
    <div class="entete no-print">
        <div>
            <h1>{{ __('Vente n° :id', ['id' => $vente->id]) }}</h1>
            <p><a href="{{ route('ventes.index', ['date' => $vente->created_at->format('Y-m-d')]) }}">{{ __('← Ventes du :date', ['date' => $vente->created_at->format('d/m/Y')]) }}</a></p>
        </div>
        <div class="inline">
            <button type="button" class="btn btn-2" onclick="window.print()">{{ __('Imprimer le ticket') }}</button>
            <a href="{{ route('caisse') }}" class="btn">{{ __('Nouvelle vente') }}</a>
        </div>
    </div>

    <div class="card">
        <div class="ticket">
            <div style="text-align: center;">
                <strong>{{ __(config('app.name')) }}</strong><br>
                {{ __('Ticket n° :id', ['id' => $vente->id]) }}<br>
                {{ $vente->created_at->format('d/m/Y H:i') }}
            </div>
            <div class="sep"></div>
            <table>
                @foreach ($vente->lignes as $ligne)
                    <tr>
                        <td>{{ $ligne->quantite }} × {{ $ligne->nom }}</td>
                        <td class="right nowrap">{{ mru($ligne->total) }}</td>
                    </tr>
                @endforeach
            </table>
            <div class="sep"></div>
            <table>
                <tr><td><strong>{{ __('TOTAL') }}</strong></td><td class="right"><strong>{{ mru($vente->total) }}</strong></td></tr>
                <tr><td>{{ __('Paiement') }}</td><td class="right">{{ $vente->mode_paiement_libelle }}</td></tr>
                @if ($vente->montant_recu !== null)
                    <tr><td>{{ __('Reçu') }}</td><td class="right">{{ mru($vente->montant_recu) }}</td></tr>
                    <tr><td>{{ __('Rendu') }}</td><td class="right">{{ mru($vente->monnaie_rendue) }}</td></tr>
                @endif
            </table>
            <div class="sep"></div>
            <div style="text-align: center;">{{ __('Merci et à bientôt !') }}</div>
        </div>
    </div>

    <form method="POST" action="{{ route('ventes.destroy', $vente) }}" class="mt no-print"
          onsubmit="return confirm(@js(__('Annuler la vente n° :id (:total) ? Elle sera supprimée des ventes et du tableau de bord.', ['id' => $vente->id, 'total' => mru($vente->total)])))">
        @csrf @method('DELETE')
        <button class="btn btn-danger btn-sm">{{ __('Annuler cette vente') }}</button>
    </form>
@endsection
