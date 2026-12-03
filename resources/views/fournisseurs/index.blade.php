@extends('layouts.app')

@section('title', __('Fournisseurs'))

@section('content')
    <div class="entete">
        <div>
            <h1>{{ __('Fournisseurs') }}</h1>
            <p>{{ __('Moulin, grossiste, livreur de gaz… et ce qu\'on leur doit.') }}</p>
        </div>
        <a href="{{ route('achats.index') }}" class="btn btn-2">{{ __('Voir les achats') }}</a>
    </div>

    <div class="grille" style="grid-template-columns: minmax(0, 2fr) minmax(0, 1fr); align-items: start;">
        <div class="card">
            @if ($fournisseurs->isEmpty())
                <p class="muted">{{ __('Aucun fournisseur pour l\'instant.') }}</p>
            @else
                <table>
                    <thead>
                        <tr><th>{{ __('Nom') }}</th><th>{{ __('Téléphone') }}</th><th class="right">{{ __('Achats') }}</th><th class="right">{{ __('Reste à payer') }}</th><th></th></tr>
                    </thead>
                    <tbody>
                        @foreach ($fournisseurs as $f)
                            @php($reste = (int) $f->total_achats - (int) $f->total_paye)
                            <tr>
                                <td>
                                    <a href="{{ route('achats.index', ['fournisseur' => $f->id]) }}"><strong>{{ $f->nom }}</strong></a>
                                    @if ($f->note) <div class="muted" style="font-size: .85rem;">{{ $f->note }}</div> @endif
                                </td>
                                <td class="nowrap">{{ $f->telephone ?? '—' }}</td>
                                <td class="right nowrap">{{ $f->achats_count }} · {{ mru((int) $f->total_achats) }}</td>
                                <td class="right nowrap">
                                    @if ($reste > 0)
                                        <span class="badge alerte">{{ mru($reste) }}</span>
                                    @else
                                        <span class="muted">{{ mru(0) }}</span>
                                    @endif
                                </td>
                                <td class="right"><a href="{{ route('fournisseurs.edit', $f) }}" class="btn btn-2 btn-sm">{{ __('Modifier') }}</a></td>
                            </tr>
                        @endforeach
                    </tbody>
                </table>
            @endif
        </div>

        <div class="card">
            <h2>{{ __('Nouveau fournisseur') }}</h2>
            <form method="POST" action="{{ route('fournisseurs.store') }}">
                @csrf
                @include('fournisseurs._champs', ['fournisseur' => new \App\Models\Fournisseur()])
                <button class="btn mt">{{ __('Ajouter') }}</button>
            </form>
        </div>
    </div>
@endsection
