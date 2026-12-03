@extends('layouts.app')

@section('title', 'Commandes')

@section('content')
    <div class="entete">
        <div>
            <h1>Commandes clients</h1>
            <p>Gâteaux et autres produits sur commande. {{ $nbEnCours }} en cours.</p>
        </div>
        <a href="{{ route('commandes.create') }}" class="btn">+ Nouvelle commande</a>
    </div>

    <div class="onglets">
        @foreach (\App\Http\Controllers\CommandeController::VUES as $code => $libelle)
            <a href="{{ route('commandes.index', ['vue' => $code]) }}" @class(['onglet', 'actif' => $vue === $code])>{{ $libelle }}</a>
        @endforeach
    </div>

    <div class="card">
        @if ($commandes->isEmpty())
            <p class="muted">Aucune commande ici.</p>
        @else
            <table>
                <thead>
                    <tr><th>Retrait</th><th>Client</th><th>Commande</th><th class="right">Prix</th><th class="right">Reste à payer</th><th>État</th><th></th></tr>
                </thead>
                <tbody>
                    @foreach ($commandes as $commande)
                        <tr>
                            <td class="nowrap">@include('commandes._quand')</td>
                            <td>
                                <strong>{{ $commande->client }}</strong>
                                @if ($commande->telephone) <div class="muted" style="font-size: .85rem;">{{ $commande->telephone }}</div> @endif
                            </td>
                            <td style="max-width: 320px;">{{ \Illuminate\Support\Str::limit($commande->description, 80) }}</td>
                            <td class="right nowrap">{{ mru($commande->prix) }}</td>
                            <td class="right nowrap">
                                @if ($commande->statut === 'annulee')
                                    <span class="muted">—</span>
                                @elseif ($commande->reste > 0)
                                    {{ mru($commande->reste) }}
                                @else
                                    <span class="badge ok">✓ Payé</span>
                                @endif
                            </td>
                            <td>@include('commandes._statut')</td>
                            <td class="right"><a href="{{ route('commandes.show', $commande) }}" class="btn btn-2 btn-sm">Voir</a></td>
                        </tr>
                    @endforeach
                </tbody>
            </table>
        @endif
    </div>
@endsection
