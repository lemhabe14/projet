@extends('layouts.app')

@section('title', 'Catégories')

@section('content')
    <div class="entete">
        <div>
            <h1>Catégories</h1>
            <p>Pains, viennoiseries, gâteaux… pour ranger les produits.</p>
        </div>
    </div>

    <div class="grille g-2" style="align-items: start;">
        <div class="card">
            @if ($categories->isEmpty())
                <p class="muted">Aucune catégorie pour l'instant.</p>
            @else
                <table>
                    <thead>
                        <tr><th>Nom</th><th class="right">Produits</th><th></th></tr>
                    </thead>
                    <tbody>
                        @foreach ($categories as $categorie)
                            <tr>
                                <td>
                                    <form method="POST" action="{{ route('categories.update', $categorie) }}" class="inline">
                                        @csrf @method('PUT')
                                        <input type="text" name="nom" value="{{ $categorie->nom }}" aria-label="Nom de la catégorie" required>
                                        <button class="btn btn-2 btn-sm">Renommer</button>
                                    </form>
                                </td>
                                <td class="right">{{ $categorie->produits_count }}</td>
                                <td class="right">
                                    <form method="POST" action="{{ route('categories.destroy', $categorie) }}"
                                          onsubmit="return confirm(@js('Supprimer la catégorie « '.$categorie->nom.' » ? Ses produits resteront, sans catégorie.'))">
                                        @csrf @method('DELETE')
                                        <button class="btn btn-danger btn-sm">Supprimer</button>
                                    </form>
                                </td>
                            </tr>
                        @endforeach
                    </tbody>
                </table>
            @endif
        </div>

        <div class="card">
            <h2>Nouvelle catégorie</h2>
            <form method="POST" action="{{ route('categories.store') }}">
                @csrf
                <label for="nom">Nom</label>
                <input id="nom" type="text" name="nom" value="{{ old('nom') }}" required>
                @error('nom') <div class="error">{{ $message }}</div> @enderror
                <button class="btn mt">Ajouter</button>
            </form>
        </div>
    </div>
@endsection
