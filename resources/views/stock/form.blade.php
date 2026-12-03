@extends('layouts.app')

@section('title', $matiere->exists ? __('Modifier une matière') : __('Nouvelle matière'))

@section('content')
    <div class="entete">
        <div>
            <h1>{{ $matiere->exists ? __('Modifier « :nom »', ['nom' => $matiere->nom]) : __('Nouvelle matière première') }}</h1>
            <p><a href="{{ $matiere->exists ? route('stock.show', $matiere) : route('stock.index') }}">{{ __('← Retour') }}</a></p>
        </div>
    </div>

    <div class="card" style="max-width: 520px;">
        <form method="POST" action="{{ $matiere->exists ? route('stock.update', $matiere) : route('stock.store') }}">
            @csrf
            @if ($matiere->exists) @method('PUT') @endif

            <label for="nom">{{ __('Nom') }}</label>
            <input id="nom" type="text" name="nom" value="{{ old('nom', $matiere->nom) }}" placeholder="{{ __('Farine, sucre, levure, gaz…') }}" required autofocus>
            @error('nom') <div class="error">{{ $message }}</div> @enderror

            <label for="unite">{{ __('Unité') }}</label>
            <input id="unite" type="text" name="unite" value="{{ old('unite', $matiere->unite) }}" list="unites" required>
            <datalist id="unites">
                @foreach (\App\Models\Matiere::UNITES as $unite)
                    <option value="{{ $unite }}">
                @endforeach
            </datalist>
            @error('unite') <div class="error">{{ $message }}</div> @enderror

            @unless ($matiere->exists)
                <label for="stock_initial">{{ __('Stock actuel') }}</label>
                <input id="stock_initial" type="number" name="stock_initial" min="0" step="any" value="{{ old('stock_initial') }}" placeholder="0">
                @error('stock_initial') <div class="error">{{ $message }}</div> @enderror
            @endunless

            <label for="seuil_alerte">{{ __("Seuil d'alerte") }}</label>
            <input id="seuil_alerte" type="number" name="seuil_alerte" min="0" step="any" value="{{ old('seuil_alerte', $matiere->seuil_alerte) }}" placeholder="{{ __('Exemple : 50') }}">
            <div class="muted" style="font-size: .9rem; margin-top: 4px;">{{ __("Quand le stock descend à ce niveau, une alerte s'affiche sur le tableau de bord.") }}</div>
            @error('seuil_alerte') <div class="error">{{ $message }}</div> @enderror

            <div class="inline mt">
                <button class="btn">{{ __('Enregistrer') }}</button>
                <a href="{{ $matiere->exists ? route('stock.show', $matiere) : route('stock.index') }}" class="btn btn-2">{{ __('Annuler') }}</a>
            </div>
        </form>

        @if ($matiere->exists)
            <form method="POST" action="{{ route('stock.destroy', $matiere) }}" class="mt"
                  onsubmit="return confirm(@js(__('Supprimer « :nom » et tout son historique de stock ?', ['nom' => $matiere->nom])))">
                @csrf @method('DELETE')
                <button class="btn btn-danger btn-sm">{{ __('Supprimer cette matière') }}</button>
            </form>
        @endif
    </div>
@endsection
