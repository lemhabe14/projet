@extends('layouts.app')

@section('title', __('Catégories'))

@section('content')
    <div class="entete">
        <div>
            <h1>{{ __('Catégories') }}</h1>
            <p>{{ __('Pains, viennoiseries, gâteaux… pour ranger les produits.') }}</p>
        </div>
    </div>

    <div class="grille g-2" style="align-items: start;">
        <div class="card">
            @if ($categories->isEmpty())
                <p class="muted">{{ __("Aucune catégorie pour l'instant.") }}</p>
            @else
                <table>
                    <thead>
                        <tr><th>{{ __('Nom') }}</th><th class="right">{{ __('Produits') }}</th><th></th></tr>
                    </thead>
                    <tbody>
                        @foreach ($categories as $categorie)
                            <tr>
                                <td>
                                    <form method="POST" action="{{ route('categories.update', $categorie) }}" class="inline">
                                        @csrf @method('PUT')
                                        <input type="text" name="nom" value="{{ $categorie->nom }}" aria-label="{{ __('Nom de la catégorie') }}" required>
                                        <button class="btn btn-2 btn-sm">{{ __('Renommer') }}</button>
                                    </form>
                                </td>
                                <td class="right">{{ $categorie->produits_count }}</td>
                                <td class="right">
                                    <form method="POST" action="{{ route('categories.destroy', $categorie) }}"
                                          onsubmit="return confirm(@js(__('Supprimer la catégorie « :nom » ? Ses produits resteront, sans catégorie.', ['nom' => $categorie->nom])))">
                                        @csrf @method('DELETE')
                                        <button class="btn btn-danger btn-sm">{{ __('Supprimer') }}</button>
                                    </form>
                                </td>
                            </tr>
                        @endforeach
                    </tbody>
                </table>
            @endif
        </div>

        <div class="card">
            <h2>{{ __('Nouvelle catégorie') }}</h2>
            <form method="POST" action="{{ route('categories.store') }}">
                @csrf
                <label for="nom">{{ __('Nom') }}</label>
                <input id="nom" type="text" name="nom" value="{{ old('nom') }}" required>
                @error('nom') <div class="error">{{ $message }}</div> @enderror
                <button class="btn mt">{{ __('Ajouter') }}</button>
            </form>
        </div>
    </div>
@endsection
