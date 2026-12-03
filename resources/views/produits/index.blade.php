@extends('layouts.app')

@section('title', 'Produits')

@section('content')
    <div class="entete">
        <div>
            <h1>Produits</h1>
            <p>{{ $produits->count() }} produit(s). Les produits inactifs n'apparaissent pas à la caisse.</p>
        </div>
        <a href="{{ route('produits.create') }}" class="btn">+ Nouveau produit</a>
    </div>

    <div class="card">
        <form method="GET" class="inline" style="margin-bottom: 12px;">
            <input type="text" name="q" value="{{ request('q') }}" placeholder="Rechercher un produit" aria-label="Rechercher">
            <select name="categorie" aria-label="Catégorie">
                <option value="">Toutes les catégories</option>
                @foreach ($categories as $categorie)
                    <option value="{{ $categorie->id }}" @selected(request('categorie') == $categorie->id)>{{ $categorie->nom }}</option>
                @endforeach
            </select>
            <button class="btn btn-2">Filtrer</button>
        </form>

        @if ($produits->isEmpty())
            <p class="muted">Aucun produit. <a href="{{ route('produits.create') }}">Ajouter le premier produit</a>.</p>
        @else
            <table>
                <thead>
                    <tr><th>Nom</th><th>Catégorie</th><th class="right">Prix</th><th>État</th><th></th></tr>
                </thead>
                <tbody>
                    @foreach ($produits as $produit)
                        <tr>
                            <td><strong>{{ $produit->nom }}</strong></td>
                            <td class="muted">{{ $produit->categorie?->nom ?? '—' }}</td>
                            <td class="right nowrap">{{ mru($produit->prix) }}</td>
                            <td>
                                @if ($produit->actif)
                                    <span class="badge ok">Actif</span>
                                @else
                                    <span class="badge">Inactif</span>
                                @endif
                            </td>
                            <td class="right"><a href="{{ route('produits.edit', $produit) }}" class="btn btn-2 btn-sm">Modifier</a></td>
                        </tr>
                    @endforeach
                </tbody>
            </table>
        @endif
    </div>
@endsection
