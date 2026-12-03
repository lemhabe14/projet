@extends('layouts.app')

@section('title', 'Production')

@section('content')
    <div class="entete">
        <div>
            <h1>Production du {{ $jour->format('d/m/Y') }}</h1>
            <p>Le matin : prévu et produit. Le soir : invendus et pertes.</p>
        </div>
        <div class="inline">
            <a href="{{ route('production.index', ['date' => $jour->subDay()->format('Y-m-d')]) }}" class="btn btn-2" aria-label="Jour précédent">←</a>
            <form method="GET" class="inline">
                <input type="date" name="date" value="{{ $jour->format('Y-m-d') }}" max="{{ now()->addDay()->format('Y-m-d') }}" aria-label="Date" onchange="this.form.submit()">
            </form>
            @if ($jour->lt(today()->addDay()))
                <a href="{{ route('production.index', ['date' => $jour->addDay()->format('Y-m-d')]) }}" class="btn btn-2" aria-label="Jour suivant">→</a>
            @endif
        </div>
    </div>

    <div class="grille g-4">
        <div class="card tuile">
            <div class="label">Produit</div>
            <div class="valeur">{{ $totaux['produite'] }}</div>
            <div class="detail">pièces fabriquées</div>
        </div>
        <div class="card tuile">
            <div class="label">Vendu (caisse)</div>
            <div class="valeur">{{ $totaux['vendus'] }}</div>
            <div class="detail">pièces vendues ce jour</div>
        </div>
        <div class="card tuile">
            <div class="label">Invendus</div>
            <div class="valeur">{{ $totaux['invendus'] }}</div>
            <div class="detail">restés en fin de journée</div>
        </div>
        <div class="card tuile">
            <div class="label">Pertes</div>
            <div class="valeur">{{ mru($totaux['valeur_pertes']) }}</div>
            <div class="detail">{{ $totaux['pertes'] }} pièce(s) jetée(s) ou abîmée(s)</div>
        </div>
    </div>

    @if ($errors->any())
        <div class="flash erreur mt">Vérifiez les quantités : elles doivent être des nombres entiers positifs.</div>
    @endif

    <div class="card mt">
        @if ($lignes->isEmpty())
            <p class="muted">Aucun produit actif. <a href="{{ route('produits.create') }}">Ajoutez des produits</a> d'abord.</p>
        @else
            <form method="POST" action="{{ route('production.store', ['date' => $jour->format('Y-m-d')]) }}">
                @csrf
                <table class="saisie">
                    <thead>
                        <tr>
                            <th>Produit</th>
                            <th class="right">Prévu</th>
                            <th class="right">Produit</th>
                            <th class="right" title="Calculé automatiquement depuis la caisse">Vendu</th>
                            <th class="right" title="Restés en fin de journée">Invendus</th>
                            <th class="right" title="Jetés ou abîmés">Pertes</th>
                            <th class="right" title="Produit − vendu − invendus − pertes. Si ce n'est pas 0, une partie n'est pas expliquée.">Écart</th>
                        </tr>
                    </thead>
                    <tbody>
                        @php($categorie = false)
                        @foreach ($lignes as $ligne)
                            @php($p = $ligne['production'])
                            @php($id = $ligne['produit']->id)
                            @if ($categorie !== ($ligne['produit']->categorie?->nom))
                                @php($categorie = $ligne['produit']->categorie?->nom)
                                <tr class="groupe"><td colspan="7">{{ $categorie ?? 'Sans catégorie' }}</td></tr>
                            @endif
                            <tr>
                                <td>
                                    <strong>{{ $ligne['produit']->nom }}</strong>
                                    @unless ($ligne['produit']->actif) <span class="badge">Inactif</span> @endunless
                                </td>
                                @foreach (['quantite_prevue', 'quantite_produite'] as $champ)
                                    <td class="right">
                                        <input type="number" min="0" step="1" inputmode="numeric" class="qte-saisie"
                                               name="lignes[{{ $id }}][{{ $champ }}]"
                                               value="{{ old("lignes.$id.$champ", $p?->$champ) }}"
                                               aria-label="{{ $champ === 'quantite_prevue' ? 'Prévu' : 'Produit' }} : {{ $ligne['produit']->nom }}">
                                    </td>
                                @endforeach
                                <td class="right muted">{{ $ligne['vendus'] }}</td>
                                @foreach (['invendus' => 'Invendus', 'pertes' => 'Pertes'] as $champ => $libelle)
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
                                        <span class="badge alerte" title="{{ $ligne['ecart'] > 0 ? 'Pièces manquantes : non vendues en caisse ?' : 'Plus de pièces comptées que produites' }}">{{ $ligne['ecart'] > 0 ? '+' : '' }}{{ $ligne['ecart'] }}</span>
                                    @endif
                                </td>
                            </tr>
                        @endforeach
                    </tbody>
                </table>
                <div class="inline mt" style="justify-content: space-between; flex-wrap: wrap;">
                    <span class="muted" style="font-size: .9rem;">Laissez une ligne vide si le produit n'a pas été fabriqué. L'écart s'affiche une fois les invendus saisis.</span>
                    <button class="btn">Enregistrer</button>
                </div>
            </form>
        @endif
    </div>
@endsection
