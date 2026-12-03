@extends('layouts.app')

@section('title', __('Produits'))

@section('content')
    <div class="entete">
        <div>
            <h1>{{ __('Produits') }}</h1>
            <p>{{ __(":nombre produit(s). Les produits inactifs n'apparaissent pas à la caisse.", ['nombre' => $produits->count()]) }}</p>
        </div>
        <a href="{{ route('produits.create') }}" class="btn">+ {{ __('Nouveau produit') }}</a>
    </div>

    <div class="card">
        <form method="GET" class="inline" style="margin-bottom: 12px;">
            <input type="text" name="q" value="{{ request('q') }}" placeholder="{{ __('Rechercher un produit') }}" aria-label="{{ __('Rechercher') }}">
            <select name="categorie" aria-label="{{ __('Catégorie') }}">
                <option value="">{{ __('Toutes les catégories') }}</option>
                @foreach ($categories as $categorie)
                    <option value="{{ $categorie->id }}" @selected(request('categorie') == $categorie->id)>{{ $categorie->nom }}</option>
                @endforeach
            </select>
            <button class="btn btn-2">{{ __('Filtrer') }}</button>
        </form>

        @if ($produits->isEmpty())
            <p class="muted">{!! __('Aucun produit. :lien.', ['lien' => '<a href="'.e(route('produits.create')).'">'.e(__('Ajouter le premier produit')).'</a>']) !!}</p>
        @else
            <table>
                <thead>
                    <tr><th>{{ __('Nom') }}</th><th>{{ __('Catégorie') }}</th><th class="right">{{ __('Prix') }}</th><th>{{ __('Recette') }}</th><th>{{ __('État') }}</th><th></th></tr>
                </thead>
                <tbody>
                    @foreach ($produits as $produit)
                        <tr>
                            <td><strong>{{ $produit->nom }}</strong></td>
                            <td class="muted">{{ $produit->categorie?->nom ?? '—' }}</td>
                            <td class="right nowrap">{{ mru($produit->prix) }}</td>
                            <td class="muted">{{ $produit->recette_count ? __(':nombre matière(s)', ['nombre' => $produit->recette_count]) : '—' }}</td>
                            <td>
                                @if ($produit->actif)
                                    <span class="badge ok">{{ __('Actif') }}</span>
                                @else
                                    <span class="badge">{{ __('Inactif') }}</span>
                                @endif
                            </td>
                            <td class="right"><a href="{{ route('produits.edit', $produit) }}" class="btn btn-2 btn-sm">{{ __('Modifier') }}</a></td>
                        </tr>
                    @endforeach
                </tbody>
            </table>
        @endif
    </div>
@endsection
