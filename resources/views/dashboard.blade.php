@extends('layouts.app')

@section('title', __('Tableau de bord'))

@section('content')
    <div class="entete">
        <div>
            <h1>{{ __('Tableau de bord') }}</h1>
            <p>{{ ucfirst(now()->isoFormat('dddd D MMMM YYYY')) }} · {{ __('Bonjour :nom', ['nom' => auth()->user()->name]) }}</p>
        </div>
        <a href="{{ route('caisse') }}" class="btn">+ {{ __('Nouvelle vente') }}</a>
    </div>

    @if ($nbProduits === 0)
        <div class="flash">{!! __('Pour commencer, :produits avec leurs prix, puis faites vos ventes depuis la :caisse.', [
            'produits' => '<a href="'.e(route('produits.create')).'">'.e(__('ajoutez vos produits')).'</a>',
            'caisse' => '<a href="'.e(route('caisse')).'">'.e(__('caisse')).'</a>',
        ]) !!}</div>
    @endif

    @if ($alertesStock->isNotEmpty())
        <div class="flash alerte" role="alert">
            <strong>⚠ {{ __('Stock bas :') }}</strong>
            @foreach ($alertesStock as $matiere)
                <a href="{{ route('stock.show', $matiere) }}">{{ $matiere->nom }}</a>
                ({{ $matiere->etat === 'epuise' ? __('épuisé') : __(':qte :unite restant', ['qte' => qte($matiere->stock), 'unite' => $matiere->unite]) }})@if (! $loop->last), @endif
            @endforeach
            — <a href="{{ route('stock.index') }}">{{ __('voir le stock') }}</a>
        </div>
    @endif

    {{-- Chiffres clés --}}
    <div class="grille g-4">
        <div class="card tuile">
            <div class="label">{!! __("Chiffre d'affaires aujourd'hui") !!}</div>
            <div class="valeur">{{ mru($caJour) }}</div>
            <div class="detail">
                @if ($caHier > 0)
                    @php($ecart = (int) round(($caJour - $caHier) * 100 / $caHier))
                    <span style="color: {{ $ecart >= 0 ? 'var(--vert)' : 'var(--rouge)' }}">{{ $ecart >= 0 ? '▲ +' : '▼ ' }}{{ $ecart }} %</span> {{ __('par rapport à hier') }}
                @else
                    {{ __('Hier : :montant', ['montant' => mru($caHier)]) }}
                @endif
            </div>
        </div>
        <div class="card tuile">
            <div class="label">{{ __("Ventes aujourd'hui") }}</div>
            <div class="valeur">{{ $nbJour }}</div>
            <div class="detail">{{ __('Panier moyen : :montant', ['montant' => mru($panierMoyen)]) }}</div>
        </div>
        <div class="card tuile">
            <div class="label">{{ __('Cette semaine') }}</div>
            <div class="valeur">{{ mru($caSemaine) }}</div>
            <div class="detail">{{ __('Depuis lundi') }}</div>
        </div>
        <div class="card tuile">
            <div class="label">{{ __('Ce mois') }}</div>
            <div class="valeur">{{ mru($caMois) }}</div>
            <div class="detail">{{ ucfirst($mois) }}</div>
        </div>
    </div>

    {{-- Commandes à retirer --}}
    <div class="card mt">
        <div class="entete" style="margin-bottom: 8px;">
            <h2 style="margin: 0;">{{ __("Commandes à retirer aujourd'hui et demain") }}</h2>
            <a href="{{ route('commandes.create') }}" class="btn btn-2 btn-sm">+ {{ __('Nouvelle commande') }}</a>
        </div>
        @if ($commandes->isEmpty())
            <p class="muted" style="margin: 0;">{{ __("Aucune commande à retirer d'ici demain.") }}</p>
        @else
            <table>
                <tbody>
                    @foreach ($commandes as $commande)
                        <tr>
                            <td class="nowrap">@include('commandes._quand')</td>
                            <td><strong>{{ $commande->client }}</strong> <span class="muted">{{ $commande->telephone }}</span></td>
                            <td>{{ \Illuminate\Support\Str::limit($commande->description, 60) }}</td>
                            <td class="right nowrap">{{ $commande->reste > 0 ? __('Reste :montant', ['montant' => mru($commande->reste)]) : __('✓ Payé') }}</td>
                            <td>@include('commandes._statut')</td>
                            <td class="right"><a href="{{ route('commandes.show', $commande) }}" class="btn btn-2 btn-sm">{{ __('Voir') }}</a></td>
                        </tr>
                    @endforeach
                </tbody>
            </table>
        @endif
    </div>

    <div class="grille g-2 mt">
        {{-- Bénéfice simple du mois --}}
        <div class="card">
            <h2>{{ __('Bénéfice simple de :mois', ['mois' => $mois]) }}</h2>
            <table>
                <tbody>
                    <tr><td>{{ __('Ventes') }}</td><td class="right nowrap">{{ mru($caMois) }}</td></tr>
                    <tr><td>− {{ __('Achats') }} <span class="muted">({{ $nbAchatsMois }}) · <a href="{{ route('achats.index') }}">{{ __('voir') }}</a></span></td><td class="right nowrap">− {{ mru($achatsMois) }}</td></tr>
                    <tr><td>− {{ __('Dépenses') }} <span class="muted">· <a href="{{ route('depenses.index') }}">{{ __('voir') }}</a></span></td><td class="right nowrap">− {{ mru($depensesMois) }}</td></tr>
                    <tr style="border-top: 2px solid var(--texte);">
                        <td><strong>{{ $benefice >= 0 ? __('Bénéfice') : __('Perte') }}</strong></td>
                        <td class="right nowrap" style="font-size: 1.3rem; color: {{ $benefice >= 0 ? 'var(--vert)' : 'var(--rouge)' }};">
                            <strong>{{ $benefice >= 0 ? '▲' : '▼ −' }} {{ mru(abs($benefice)) }}</strong>
                        </td>
                    </tr>
                </tbody>
            </table>
            <p class="muted" style="font-size: .85rem; margin-bottom: 0;">{{ __('Calcul simple : ventes encaissées moins achats et dépenses du mois (même non payés).') }}</p>
        </div>

        {{-- Dettes fournisseurs --}}
        <div class="card">
            <h2>{{ __('À payer aux fournisseurs : :montant', ['montant' => mru($totalDettes)]) }}</h2>
            @if ($dettes->isEmpty())
                <p class="muted">{{ __('Aucune dette : tous les achats sont payés.') }}</p>
            @else
                <table>
                    <tbody>
                        @foreach ($dettes as $d)
                            <tr>
                                <td><a href="{{ route('achats.index', ['fournisseur' => $d['fournisseur']->id, 'non_payes' => 1]) }}">{{ $d['fournisseur']->nom }}</a></td>
                                <td class="muted nowrap">{{ $d['fournisseur']->telephone }}</td>
                                <td class="right nowrap"><strong>{{ mru($d['reste']) }}</strong></td>
                            </tr>
                        @endforeach
                    </tbody>
                </table>
            @endif
        </div>
    </div>

    <div class="grille g-2 mt">
        {{-- Chiffre d'affaires des 7 derniers jours --}}
        <div class="card">
            <h2>{{ __("Chiffre d'affaires des 7 derniers jours") }}</h2>
            @if (array_sum(array_column($jours, 'total')) === 0)
                <p class="muted">{{ __('Aucune vente ces 7 derniers jours. Le graphique apparaîtra dès la première vente.') }}</p>
            @else
            <div class="max-label">{{ __('Jour le plus haut : :montant', ['montant' => mru($maxJour > 1 ? $maxJour : 0)]) }}</div>
            <div class="colonnes" role="list" aria-label="{{ __("Chiffre d'affaires par jour") }}">
                @foreach ($jours as $jour)
                    <div class="colonne" role="listitem" tabindex="0"
                         aria-label="{{ __(':jour : :montant, :nombre vente(s)', ['jour' => $jour['long'], 'montant' => mru($jour['total']), 'nombre' => $jour['nombre']]) }}">
                        <div class="barre" style="height: {{ round($jour['total'] * 100 / $maxJour, 1) }}%"></div>
                        <div class="bulle"><strong>{{ ucfirst($jour['long']) }}</strong><br>{{ mru($jour['total']) }} · {{ __(':nombre vente(s)', ['nombre' => $jour['nombre']]) }}</div>
                    </div>
                @endforeach
            </div>
            <div class="jours" aria-hidden="true">
                @foreach ($jours as $jour)
                    <div @if ($loop->last) style="font-weight: 600; color: var(--texte);" @endif>{{ $jour['court'] }}</div>
                @endforeach
            </div>
            <details class="tableau">
                <summary>{{ __('Voir le tableau') }}</summary>
                <table class="mt">
                    <thead><tr><th>{{ __('Jour') }}</th><th class="right">{{ __('Ventes') }}</th><th class="right">{{ __("Chiffre d'affaires") }}</th></tr></thead>
                    <tbody>
                        @foreach ($jours as $jour)
                            <tr><td>{{ ucfirst($jour['long']) }}</td><td class="right">{{ $jour['nombre'] }}</td><td class="right nowrap">{{ mru($jour['total']) }}</td></tr>
                        @endforeach
                    </tbody>
                </table>
            </details>
            @endif
        </div>

        {{-- Meilleures ventes du mois --}}
        <div class="card">
            <h2>{{ __('Meilleures ventes du mois') }}</h2>
            @if ($meilleures->isEmpty())
                <p class="muted">{{ __('Pas encore de ventes ce mois-ci.') }}</p>
            @else
                @php($maxQte = max(1, (int) $meilleures->max('quantite')))
                <ul class="hbarres">
                    @foreach ($meilleures as $produit)
                        <li title="{{ __(':nom : :quantite vendu(s), :montant', ['nom' => $produit->nom, 'quantite' => $produit->quantite, 'montant' => mru((int) $produit->montant)]) }}">
                            <span class="nom">{{ $produit->nom }}</span>
                            <span class="piste">
                                <span class="barre" style="width: {{ round($produit->quantite * 100 / $maxQte * 0.75, 1) }}%"></span>
                                <span class="val">{{ $produit->quantite }} · {{ mru((int) $produit->montant) }}</span>
                            </span>
                        </li>
                    @endforeach
                </ul>
            @endif
        </div>
    </div>

    <div class="grille g-2 mt">
        {{-- Encaissements du jour par mode de paiement --}}
        <div class="card">
            <h2>{{ __("Encaissements d'aujourd'hui par mode de paiement") }}</h2>
            @if (empty($paiements))
                <p class="muted">{{ __("Aucune vente aujourd'hui.") }}</p>
            @else
                @php($maxPaiement = max(1, max(array_column($paiements, 'total'))))
                <ul class="hbarres">
                    @foreach ($paiements as $p)
                        <li title="{{ __(':mode : :montant, :nombre vente(s)', ['mode' => __($p['libelle']), 'montant' => mru($p['total']), 'nombre' => $p['nombre']]) }}">
                            <span class="nom">{{ __($p['libelle']) }}</span>
                            <span class="piste">
                                <span class="barre" style="width: {{ round($p['total'] * 100 / $maxPaiement * 0.6, 1) }}%"></span>
                                <span class="val">{{ mru($p['total']) }} · {{ __(':nombre vente(s)', ['nombre' => $p['nombre']]) }}</span>
                            </span>
                        </li>
                    @endforeach
                </ul>
            @endif
            <p class="mt" style="margin-bottom: 0;"><a href="{{ route('ventes.index') }}">{{ __('Voir la clôture de caisse →') }}</a></p>
        </div>

        {{-- Dernières ventes --}}
        <div class="card">
            <h2>{{ __('Dernières ventes') }}</h2>
            @if ($dernieres->isEmpty())
                <p class="muted">{{ __('Aucune vente enregistrée.') }}</p>
            @else
                <table>
                    <tbody>
                        @foreach ($dernieres as $vente)
                            <tr>
                                <td class="nowrap"><a href="{{ route('ventes.show', $vente) }}">{{ __('N° :id', ['id' => $vente->id]) }}</a></td>
                                <td class="muted">{{ $vente->created_at->isToday() ? $vente->created_at->format('H:i') : $vente->created_at->format('d/m H:i') }}</td>
                                <td class="muted">{{ __(':nombre article(s)', ['nombre' => (int) $vente->lignes_sum_quantite]) }} · {{ $vente->mode_paiement_libelle }}</td>
                                <td class="right nowrap"><strong>{{ mru($vente->total) }}</strong></td>
                            </tr>
                        @endforeach
                    </tbody>
                </table>
            @endif
        </div>
    </div>

    <div class="grille g-2 mt">
        {{-- Production d'aujourd'hui --}}
        <div class="card">
            <h2>{{ __("Production d'aujourd'hui") }}</h2>
            @if (! $production['saisie'])
                <p class="muted">{{ __("La production du jour n'est pas encore saisie.") }}</p>
                <a href="{{ route('production.index') }}" class="btn btn-2 btn-sm">{{ __('Saisir la production') }}</a>
            @else
                <table>
                    <tbody>
                        <tr><td>{{ __('Pièces produites') }}</td><td class="right"><strong>{{ $production['produite'] }}</strong></td></tr>
                        <tr><td>{{ __('Invendus en fin de journée') }}</td><td class="right"><strong>{{ $production['invendus'] }}</strong></td></tr>
                        <tr><td>{{ __('Pertes (jetés ou abîmés)') }}</td><td class="right nowrap"><strong>{{ mru($production['pertes']) }}</strong></td></tr>
                    </tbody>
                </table>
                <p class="mt" style="margin-bottom: 0;"><a href="{{ route('production.index') }}">{{ __('Voir la production du jour →') }}</a></p>
            @endif
        </div>

        {{-- Pertes du mois --}}
        <div class="card">
            <h2>{{ __('Pertes du mois : :montant', ['montant' => mru($totalPertesMois)]) }}</h2>
            @if ($pertesMois->isEmpty())
                <p class="muted">{{ __('Aucune perte saisie ce mois-ci.') }}</p>
            @else
                @php($maxPerte = max(1, (int) $pertesMois->max('valeur')))
                <ul class="hbarres">
                    @foreach ($pertesMois as $perte)
                        <li title="{{ __(':nom : :quantite pièce(s), :montant', ['nom' => $perte['nom'], 'quantite' => $perte['quantite'], 'montant' => mru($perte['valeur'])]) }}">
                            <span class="nom">{{ $perte['nom'] }}</span>
                            <span class="piste">
                                <span class="barre" style="width: {{ round($perte['valeur'] * 100 / $maxPerte * 0.6, 1) }}%"></span>
                                <span class="val">{{ mru($perte['valeur']) }} · {{ __(':nombre pièce(s)', ['nombre' => $perte['quantite']]) }}</span>
                            </span>
                        </li>
                    @endforeach
                </ul>
            @endif
        </div>
    </div>
@endsection
