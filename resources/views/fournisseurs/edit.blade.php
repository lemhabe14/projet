@extends('layouts.app')

@section('title', 'Modifier un fournisseur')

@section('content')
    <div class="entete">
        <div>
            <h1>Modifier « {{ $fournisseur->nom }} »</h1>
            <p><a href="{{ route('fournisseurs.index') }}">← Retour aux fournisseurs</a></p>
        </div>
    </div>

    <div class="card" style="max-width: 520px;">
        <form method="POST" action="{{ route('fournisseurs.update', $fournisseur) }}">
            @csrf @method('PUT')
            @include('fournisseurs._champs')
            <div class="inline mt">
                <button class="btn">Enregistrer</button>
                <a href="{{ route('fournisseurs.index') }}" class="btn btn-2">Annuler</a>
            </div>
        </form>

        <form method="POST" action="{{ route('fournisseurs.destroy', $fournisseur) }}" class="mt"
              onsubmit="return confirm(@js('Supprimer le fournisseur « '.$fournisseur->nom.' » ?'))">
            @csrf @method('DELETE')
            <button class="btn btn-danger btn-sm">Supprimer ce fournisseur</button>
        </form>
    </div>
@endsection
