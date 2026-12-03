@extends('layouts.app')

@section('title', $matiere->nom)

@section('content')
    <div class="entete">
        <div>
            <h1>{{ $matiere->nom }}</h1>
            <p><a href="{{ route('stock.index') }}">{{ __('← Retour au stock') }}</a></p>
        </div>
        <a href="{{ route('stock.edit', $matiere) }}" class="btn btn-2">{{ __('Modifier') }}</a>
    </div>

    @if ($errors->any())
        <div class="flash erreur">{{ $errors->first() }}</div>
    @endif

    <div class="grille g-4">
        <div class="card tuile">
            <div class="label">{{ __('En stock') }}</div>
            <div class="valeur">{{ qte($matiere->stock) }} {{ $matiere->unite }}</div>
            <div class="detail">@include('stock._etat')</div>
        </div>
        <div class="card tuile">
            <div class="label">{{ __("Seuil d'alerte") }}</div>
            <div class="valeur">{{ $matiere->seuil_alerte !== null ? qte($matiere->seuil_alerte).' '.$matiere->unite : '—' }}</div>
            <div class="detail">{{ $matiere->seuil_alerte === null ? __('Pas de seuil : alerte seulement à 0') : __('Alerte à ce niveau ou en dessous') }}</div>
        </div>
    </div>

    <p class="muted">
        @if ($recettes->isEmpty())
            {{ __("Cette matière n'est dans aucune recette : seules les sorties notées ici la retirent du stock.") }}
        @else
            {{ __('Utilisée dans les recettes (pour 1 pièce) :') }}
            @foreach ($recettes as $r)
                <a href="{{ route('produits.edit', $r->produit_id) }}">{{ $r->produit->nom }}</a> ({{ qte($r->quantite) }} {{ $matiere->unite }}){{ $loop->last ? '.' : ',' }}
            @endforeach
        @endif
    </p>

    <div class="grille g-2 mt" style="align-items: start;">
        <div class="card">
            <h2>{{ __('Entrée ou sortie') }}</h2>
            <form method="POST" action="{{ route('stock.mouvement', $matiere) }}">
                @csrf
                <div class="modes" style="grid-template-columns: repeat(2, 1fr);">
                    <label><input type="radio" name="type" value="sortie" @checked(old('type', 'sortie') === 'sortie')> <span>− {{ __('Sortie (utilisé)') }}</span></label>
                    <label><input type="radio" name="type" value="entree" @checked(old('type') === 'entree')> <span>+ {{ __('Entrée (reçu)') }}</span></label>
                </div>
                <label for="quantite">{{ __('Quantité (:unite)', ['unite' => $matiere->unite]) }}</label>
                <input id="quantite" type="number" name="quantite" min="0" step="any" required>
                <label for="note">{{ __('Note (facultatif)') }}</label>
                <input id="note" type="text" name="note" maxlength="255" placeholder="{{ __('Exemple : livraison du fournisseur') }}">
                <button class="btn mt">{{ __('Enregistrer') }}</button>
            </form>
        </div>

        <div class="card">
            <h2>{{ __('Inventaire') }}</h2>
            <p class="muted" style="margin-top: 0;">{{ __("Après avoir compté le stock réel, saisissez la quantité trouvée. Le stock sera corrigé et la différence notée dans l'historique.") }}</p>
            <form method="POST" action="{{ route('stock.mouvement', $matiere) }}">
                @csrf
                <input type="hidden" name="type" value="inventaire">
                <label for="compte">{{ __('Quantité comptée (:unite)', ['unite' => $matiere->unite]) }}</label>
                <input id="compte" type="number" name="quantite" min="0" step="any" required>
                <button class="btn btn-2 mt">{{ __('Corriger le stock') }}</button>
            </form>
        </div>
    </div>

    <div class="card mt">
        <h2>{{ __('Historique') }}</h2>
        @if ($mouvements->isEmpty())
            <p class="muted">{{ __('Aucun mouvement.') }}</p>
        @else
            <table>
                <thead>
                    <tr><th>{{ __('Date') }}</th><th>{{ __('Type') }}</th><th class="right">{{ __('Variation') }}</th><th class="right">{{ __('Stock après') }}</th><th>{{ __('Note') }}</th><th>{{ __('Par') }}</th></tr>
                </thead>
                <tbody>
                    @foreach ($mouvements as $m)
                        <tr>
                            <td class="nowrap">{{ $m->created_at->format('d/m/Y H:i') }}</td>
                            <td>{{ $m->type_libelle }}</td>
                            <td class="right nowrap">{{ $m->quantite > 0 ? '+' : '' }}{{ qte($m->quantite) }} {{ $matiere->unite }}</td>
                            <td class="right nowrap">{{ qte($m->stock_apres) }} {{ $matiere->unite }}</td>
                            <td class="muted">{{ $m->note }}</td>
                            <td class="muted">{{ $m->user?->name ?? '—' }}</td>
                        </tr>
                    @endforeach
                </tbody>
            </table>
            @if ($mouvements->count() === 100)
                <p class="muted" style="font-size: .9rem;">{{ __('Seuls les 100 derniers mouvements sont affichés.') }}</p>
            @endif
        @endif
    </div>
@endsection
