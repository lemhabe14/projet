@extends('layouts.app')

@section('title', __('Ventes'))

@section('content')
    <div class="entete">
        <div>
            <h1>{{ __('Ventes du :date', ['date' => $jour->format('d/m/Y')]) }}</h1>
            <p>{{ __('Historique et clôture de caisse.') }}</p>
        </div>
        <div class="inline no-print">
            <form method="GET" class="inline">
                <input type="date" name="date" value="{{ $jour->format('Y-m-d') }}" max="{{ now()->format('Y-m-d') }}" aria-label="{{ __('Date') }}" onchange="this.form.submit()">
            </form>
            <button type="button" class="btn btn-2" onclick="window.print()">{{ __('Imprimer la clôture') }}</button>
        </div>
    </div>

    <div class="grille g-4">
        <div class="card tuile">
            <div class="label">{{ __('Total encaissé') }}</div>
            <div class="valeur">{{ mru($total) }}</div>
            <div class="detail">{{ __(':nombre vente(s)', ['nombre' => $ventes->count()]) }}</div>
        </div>
        @foreach ($parMode as $code => $mode)
            @continue($code !== 'especes' && $mode['nombre'] === 0)
            <div class="card tuile">
                <div class="label">{{ __($mode['libelle']) }}</div>
                <div class="valeur">{{ mru($mode['total']) }}</div>
                <div class="detail">{{ __(':nombre vente(s)', ['nombre' => $mode['nombre']]) }}</div>
            </div>
        @endforeach
    </div>

    <div class="card mt">
        @if ($ventes->isEmpty())
            <p class="muted">{{ __('Aucune vente ce jour-là.') }}</p>
        @else
            <table>
                <thead>
                    <tr><th>{{ __('N°') }}</th><th>{{ __('Heure') }}</th><th>{{ __('Articles') }}</th><th>{{ __('Paiement') }}</th><th>{{ __('Vendeur') }}</th><th class="right">{{ __('Total') }}</th><th class="no-print"></th></tr>
                </thead>
                <tbody>
                    @foreach ($ventes as $vente)
                        <tr>
                            <td>{{ $vente->id }}</td>
                            <td>{{ $vente->created_at->format('H:i') }}</td>
                            <td>{{ (int) $vente->lignes_sum_quantite }}</td>
                            <td>{{ $vente->mode_paiement_libelle }}</td>
                            <td class="muted">{{ $vente->user?->name ?? '—' }}</td>
                            <td class="right nowrap"><strong>{{ mru($vente->total) }}</strong></td>
                            <td class="right no-print"><a href="{{ route('ventes.show', $vente) }}" class="btn btn-2 btn-sm">{{ __('Ticket') }}</a></td>
                        </tr>
                    @endforeach
                </tbody>
            </table>
        @endif
    </div>
@endsection
