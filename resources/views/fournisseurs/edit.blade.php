@extends('layouts.app')

@section('title', __('Modifier un fournisseur'))

@section('content')
    <div class="entete">
        <div>
            <h1>{{ __('Modifier « :nom »', ['nom' => $fournisseur->nom]) }}</h1>
            <p><a href="{{ route('fournisseurs.index') }}">{{ __('← Retour aux fournisseurs') }}</a></p>
        </div>
    </div>

    <div class="card" style="max-width: 520px;">
        <form method="POST" action="{{ route('fournisseurs.update', $fournisseur) }}">
            @csrf @method('PUT')
            @include('fournisseurs._champs')
            <div class="inline mt">
                <button class="btn">{{ __('Enregistrer') }}</button>
                <a href="{{ route('fournisseurs.index') }}" class="btn btn-2">{{ __('Annuler') }}</a>
            </div>
        </form>

        <form method="POST" action="{{ route('fournisseurs.destroy', $fournisseur) }}" class="mt"
              onsubmit="return confirm(@js(__('Supprimer le fournisseur « :nom » ?', ['nom' => $fournisseur->nom])))">
            @csrf @method('DELETE')
            <button class="btn btn-danger btn-sm">{{ __('Supprimer ce fournisseur') }}</button>
        </form>
    </div>
@endsection
