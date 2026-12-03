@extends('layouts.app')

@section('title', 'Ticket n° '.$vente->id)

@section('content')
    <div class="entete no-print">
        <div>
            <h1>Vente n° {{ $vente->id }}</h1>
            <p><a href="{{ route('ventes.index', ['date' => $vente->created_at->format('Y-m-d')]) }}">← Ventes du {{ $vente->created_at->format('d/m/Y') }}</a></p>
        </div>
        <div class="inline">
            <button type="button" class="btn btn-2" onclick="window.print()">Imprimer le ticket</button>
            <a href="{{ route('caisse') }}" class="btn">Nouvelle vente</a>
        </div>
    </div>

    <div class="card">
        <div class="ticket">
            <div style="text-align: center;">
                <strong>{{ config('app.name') }}</strong><br>
                Ticket n° {{ $vente->id }}<br>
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
                <tr><td><strong>TOTAL</strong></td><td class="right"><strong>{{ mru($vente->total) }}</strong></td></tr>
                <tr><td>Paiement</td><td class="right">{{ $vente->mode_paiement_libelle }}</td></tr>
                @if ($vente->montant_recu !== null)
                    <tr><td>Reçu</td><td class="right">{{ mru($vente->montant_recu) }}</td></tr>
                    <tr><td>Rendu</td><td class="right">{{ mru($vente->monnaie_rendue) }}</td></tr>
                @endif
            </table>
            <div class="sep"></div>
            <div style="text-align: center;">Merci et à bientôt !</div>
        </div>
    </div>

    <form method="POST" action="{{ route('ventes.destroy', $vente) }}" class="mt no-print"
          onsubmit="return confirm(@js('Annuler la vente n° '.$vente->id.' ('.mru($vente->total).') ? Elle sera supprimée des ventes et du tableau de bord.'))">
        @csrf @method('DELETE')
        <button class="btn btn-danger btn-sm">Annuler cette vente</button>
    </form>
@endsection
