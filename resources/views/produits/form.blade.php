@extends('layouts.app')

@section('title', $produit->exists ? __('Modifier un produit') : __('Nouveau produit'))

@section('content')
    <div class="entete">
        <div>
            <h1>{{ $produit->exists ? __('Modifier « :nom »', ['nom' => $produit->nom]) : __('Nouveau produit') }}</h1>
            <p><a href="{{ route('produits.index') }}">{{ __('← Retour aux produits') }}</a></p>
        </div>
    </div>

    <div class="card" style="max-width: 520px;">
        <form method="POST" action="{{ $produit->exists ? route('produits.update', $produit) : route('produits.store') }}">
            @csrf
            @if ($produit->exists) @method('PUT') @endif

            <label for="nom">{{ __('Nom') }}</label>
            <input id="nom" type="text" name="nom" value="{{ old('nom', $produit->nom) }}" required autofocus>
            @error('nom') <div class="error">{{ $message }}</div> @enderror

            <label for="categorie_id">{{ __('Catégorie') }}</label>
            <select id="categorie_id" name="categorie_id">
                <option value="">{{ __('— Sans catégorie —') }}</option>
                @foreach ($categories as $categorie)
                    <option value="{{ $categorie->id }}" @selected(old('categorie_id', $produit->categorie_id) == $categorie->id)>{{ $categorie->nom }}</option>
                @endforeach
            </select>
            @if ($categories->isEmpty())
                <div class="muted" style="font-size: .9rem; margin-top: 4px;"><a href="{{ route('categories.index') }}">{{ __('Créer des catégories') }}</a></div>
            @endif

            <label for="prix">{{ __('Prix (MRU)') }}</label>
            <input id="prix" type="number" name="prix" min="0" step="1" value="{{ old('prix', $produit->prix) }}" required>
            @error('prix') <div class="error">{{ $message }}</div> @enderror

            <label style="font-weight: normal;">
                <input type="checkbox" name="actif" value="1" @checked(old('actif', $produit->actif))> {{ __('Actif (visible à la caisse)') }}
            </label>

            <div class="inline mt">
                <button class="btn">{{ __('Enregistrer') }}</button>
                <a href="{{ route('produits.index') }}" class="btn btn-2">{{ __('Annuler') }}</a>
            </div>
        </form>

        @if ($produit->exists)
            <form method="POST" action="{{ route('produits.destroy', $produit) }}" class="mt"
                  onsubmit="return confirm(@js(__("Supprimer « :nom » ? Les anciennes ventes restent dans l'historique.", ['nom' => $produit->nom])))">
                @csrf @method('DELETE')
                <button class="btn btn-danger btn-sm">{{ __('Supprimer ce produit') }}</button>
            </form>
        @endif
    </div>
@endsection
