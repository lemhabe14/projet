@extends('layouts.app')

@section('title', __('Achats'))

@section('content')
    <div class="entete">
        <div>
            <h1>{{ $fournisseur ? __('Achats chez :nom', ['nom' => $fournisseur->nom]) : __('Achats') }}</h1>
            <p>
                @if ($fournisseur)
                    <a href="{{ route('achats.index') }}">{{ __('← Tous les achats') }}</a>
                    @if ($fournisseur->telephone) · {{ __('Tél. :telephone', ['telephone' => $fournisseur->telephone]) }} @endif
                @else
                    {{ __('Achats de farine, gaz, emballages… et paiements aux fournisseurs.') }}
                @endif
            </p>
        </div>
        <div class="inline">
            <a href="{{ route('fournisseurs.index') }}" class="btn btn-2">{{ __('Fournisseurs') }}</a>
            <a href="{{ route('achats.create', $fournisseur ? ['fournisseur' => $fournisseur->id] : []) }}" class="btn">+ {{ __('Nouvel achat') }}</a>
        </div>
    </div>

    <div class="grille g-4">
        <div class="card tuile">
            <div class="label">{{ __('Achats du mois') }}</div>
            <div class="valeur">{{ mru($achatsMois) }}</div>
            <div class="detail">{{ ucfirst(now()->isoFormat('MMMM YYYY')) }}</div>
        </div>
        <div class="card tuile">
            <div class="label">{{ __('Reste à payer') }}</div>
            <div class="valeur">{{ mru($resteDu) }}</div>
            <div class="detail">{{ $fournisseur ? __('à :nom', ['nom' => $fournisseur->nom]) : __('à tous les fournisseurs') }}</div>
        </div>
    </div>

    <div class="card mt">
        <form method="GET" class="inline" style="margin-bottom: 12px; flex-wrap: wrap;">
            <select name="fournisseur" aria-label="{{ __('Fournisseur') }}">
                <option value="">{{ __('Tous les fournisseurs') }}</option>
                @foreach ($fournisseurs as $f)
                    <option value="{{ $f->id }}" @selected($fournisseur?->id === $f->id)>{{ $f->nom }}</option>
                @endforeach
            </select>
            <label style="margin: 0; font-weight: normal;"><input type="checkbox" name="non_payes" value="1" @checked($nonPayes)> {{ __('Pas encore payés') }}</label>
            <button class="btn btn-2">{{ __('Filtrer') }}</button>
        </form>

        @if ($achats->isEmpty())
            <p class="muted">{{ $nonPayes ? __('Aucun achat à payer.') : __('Aucun achat.') }}</p>
        @else
            <table>
                <thead>
                    <tr><th>{{ __('Date') }}</th><th>{{ __('N°') }}</th><th>{{ __('Fournisseur') }}</th><th class="right">{{ __('Total') }}</th><th class="right">{{ __('Payé') }}</th><th class="right">{{ __('Reste') }}</th><th></th></tr>
                </thead>
                <tbody>
                    @foreach ($achats as $achat)
                        <tr>
                            <td class="nowrap">{{ \Carbon\Carbon::parse($achat->date)->format('d/m/Y') }}</td>
                            <td>{{ $achat->id }}</td>
                            <td>{{ $achat->fournisseur->nom }}</td>
                            <td class="right nowrap">{{ mru($achat->total) }}</td>
                            <td class="right nowrap muted">{{ mru($achat->paye) }}</td>
                            <td class="right nowrap">
                                @if ($achat->reste > 0)
                                    <span class="badge alerte">{{ mru($achat->reste) }}</span>
                                @else
                                    <span class="badge ok">✓ {{ __('Payé') }}</span>
                                @endif
                            </td>
                            <td class="right"><a href="{{ route('achats.show', $achat) }}" class="btn btn-2 btn-sm">{{ __('Voir') }}</a></td>
                        </tr>
                    @endforeach
                </tbody>
            </table>
        @endif
    </div>
@endsection
