@extends('layouts.app')

@section('title', __('Production'))

@section('content')
    <div class="entete">
        <div>
            <h1>{{ __('Production du :date', ['date' => $jour->format('d/m/Y')]) }}</h1>
            <p>{{ __('Le matin : prévu et produit. Le soir : invendus et pertes.') }}</p>
        </div>
        <div class="inline">
            <a href="{{ route('production.index', ['date' => $jour->subDay()->format('Y-m-d')]) }}" class="btn btn-2" aria-label="{{ __('Jour précédent') }}">{{ __('←') }}</a>
            <form method="GET" class="inline">
                <input type="date" name="date" value="{{ $jour->format('Y-m-d') }}" max="{{ now()->addDay()->format('Y-m-d') }}" aria-label="{{ __('Date') }}" onchange="this.form.submit()">
            </form>
            @if ($jour->lt(today()->addDay()))
                <a href="{{ route('production.index', ['date' => $jour->addDay()->format('Y-m-d')]) }}" class="btn btn-2" aria-label="{{ __('Jour suivant') }}">{{ __('→') }}</a>
            @endif
        </div>
    </div>

    <div class="grille g-4">
        <div class="card tuile">
            <div class="label">{{ __('Produit') }}</div>
            <div class="valeur">{{ $totaux['produite'] }}</div>
            <div class="detail">{{ __('pièces fabriquées') }}</div>
        </div>
        <div class="card tuile">
            <div class="label">{{ __('Vendu (caisse)') }}</div>
            <div class="valeur">{{ $totaux['vendus'] }}</div>
            <div class="detail">{{ __('pièces vendues ce jour') }}</div>
        </div>
        <div class="card tuile">
            <div class="label">{{ __('Invendus') }}</div>
            <div class="valeur">{{ $totaux['invendus'] }}</div>
            <div class="detail">{{ __('restés en fin de journée') }}</div>
        </div>
        <div class="card tuile">
            <div class="label">{{ __('Pertes') }}</div>
            <div class="valeur">{{ mru($totaux['valeur_pertes']) }}</div>
            <div class="detail">{{ __(':nb pièce(s) jetée(s) ou abîmée(s)', ['nb' => $totaux['pertes']]) }}</div>
        </div>
    </div>

    @if ($errors->any())
        <div class="flash erreur mt">{{ __('Vérifiez les quantités : elles doivent être des nombres entiers positifs.') }}</div>
    @endif

    <div class="card mt">
        @if ($lignes->isEmpty())
            <p class="muted">{{ __('Aucun produit actif.') }} <a href="{{ route('produits.create') }}">{{ __("Ajoutez des produits d'abord.") }}</a></p>
        @else
            <form method="POST" action="{{ route('production.store', ['date' => $jour->format('Y-m-d')]) }}">
                @csrf
                <table class="saisie production">
                    <thead>
                        <tr>
                            <th>{{ __('Produit') }}</th>
                            <th class="right">{{ __('Prévu') }}</th>
                            <th class="right">{{ __('Produit') }}</th>
                            <th class="right" title="{{ __('Calculé automatiquement depuis la caisse') }}">{{ __('Vendu') }}</th>
                            <th class="right" title="{{ __('Restés en fin de journée') }}">{{ __('Invendus') }}</th>
                            <th class="right" title="{{ __('Jetés ou abîmés') }}">{{ __('Pertes') }}</th>
                            <th class="right" title="{{ __("Produit − vendu − invendus − pertes. Si ce n'est pas 0, une partie n'est pas expliquée.") }}">{{ __('Écart') }}</th>
                        </tr>
                    </thead>
                    <tbody>
                        @php($categorie = false)
                        @foreach ($lignes as $ligne)
                            @php($p = $ligne['production'])
                            @php($id = $ligne['produit']->id)
                            @if ($categorie !== ($ligne['produit']->categorie?->nom))
                                @php($categorie = $ligne['produit']->categorie?->nom)
                                <tr class="groupe"><td colspan="7">{{ $categorie ?? __('Sans catégorie') }}</td></tr>
                            @endif
                            <tr>
                                <td>
                                    <strong>{{ $ligne['produit']->nom }}</strong>
                                    @unless ($ligne['produit']->actif) <span class="badge">{{ __('Inactif') }}</span> @endunless
                                </td>
                                @foreach (['quantite_prevue', 'quantite_produite'] as $champ)
                                    <td class="right">
                                        <input type="number" min="0" step="1" inputmode="numeric" class="qte-saisie"
                                               name="lignes[{{ $id }}][{{ $champ }}]"
                                               value="{{ old("lignes.$id.$champ", $p?->$champ) }}"
                                               aria-label="{{ $champ === 'quantite_prevue' ? __('Prévu') : __('Produit') }} : {{ $ligne['produit']->nom }}">
                                    </td>
                                @endforeach
                                <td class="right muted">{{ $ligne['vendus'] }}</td>
                                @foreach (['invendus' => __('Invendus'), 'pertes' => __('Pertes')] as $champ => $libelle)
                                    <td class="right">
                                        <input type="number" min="0" step="1" inputmode="numeric" class="qte-saisie"
                                               name="lignes[{{ $id }}][{{ $champ }}]"
                                               value="{{ old("lignes.$id.$champ", $p?->$champ) }}"
                                               aria-label="{{ $libelle }} : {{ $ligne['produit']->nom }}">
                                    </td>
                                @endforeach
                                <td class="right">
                                    @if ($ligne['ecart'] === null)
                                        <span class="muted">—</span>
                                    @elseif ($ligne['ecart'] === 0)
                                        <span class="badge ok">0</span>
                                    @else
                                        <span class="badge alerte" title="{{ $ligne['ecart'] > 0 ? __('Pièces manquantes : non vendues en caisse ?') : __('Plus de pièces comptées que produites') }}">{{ $ligne['ecart'] > 0 ? '+' : '' }}{{ $ligne['ecart'] }}</span>
                                    @endif
                                </td>
                            </tr>
                        @endforeach
                    </tbody>
                </table>
                <div class="inline mt" style="justify-content: space-between; flex-wrap: wrap;">
                    <span class="muted" style="font-size: .9rem;">{{ __("Laissez une ligne vide si le produit n'a pas été fabriqué. L'écart s'affiche une fois les invendus saisis.") }}
                        {{ __('Les matières des recettes sont retirées du stock selon la quantité produite.') }}</span>
                    <button class="btn">{{ __('Enregistrer') }}</button>
                </div>
            </form>
        @endif
    </div>
@endsection
