@extends('layouts.app')

@section('title', 'Tableau de bord')

@section('content')
    <div class="entete">
        <div>
            <h1>Tableau de bord</h1>
            <p>{{ ucfirst(now()->isoFormat('dddd D MMMM YYYY')) }} · Bonjour {{ auth()->user()->name }}</p>
        </div>
        <a href="{{ route('caisse') }}" class="btn">+ Nouvelle vente</a>
    </div>

    @if ($nbProduits === 0)
        <div class="flash">Pour commencer, <a href="{{ route('produits.create') }}">ajoutez vos produits</a> avec leurs prix, puis faites vos ventes depuis la <a href="{{ route('caisse') }}">caisse</a>.</div>
    @endif

    @if ($alertesStock->isNotEmpty())
        <div class="flash alerte" role="alert">
            <strong>⚠ Stock bas :</strong>
            @foreach ($alertesStock as $matiere)
                <a href="{{ route('stock.show', $matiere) }}">{{ $matiere->nom }}</a>
                ({{ $matiere->etat === 'epuise' ? 'épuisé' : qte($matiere->stock).' '.$matiere->unite.' restant' }})@if (! $loop->last), @endif
            @endforeach
            — <a href="{{ route('stock.index') }}">voir le stock</a>
        </div>
    @endif

    {{-- Chiffres clés --}}
    <div class="grille g-4">
        <div class="card tuile">
            <div class="label">Chiffre d'affaires aujourd'hui</div>
            <div class="valeur">{{ mru($caJour) }}</div>
            <div class="detail">
                @if ($caHier > 0)
                    @php($ecart = (int) round(($caJour - $caHier) * 100 / $caHier))
                    <span style="color: {{ $ecart >= 0 ? 'var(--vert)' : 'var(--rouge)' }}">{{ $ecart >= 0 ? '▲ +' : '▼ ' }}{{ $ecart }} %</span> par rapport à hier
                @else
                    Hier : {{ mru($caHier) }}
                @endif
            </div>
        </div>
        <div class="card tuile">
            <div class="label">Ventes aujourd'hui</div>
            <div class="valeur">{{ $nbJour }}</div>
            <div class="detail">Panier moyen : {{ mru($panierMoyen) }}</div>
        </div>
        <div class="card tuile">
            <div class="label">Cette semaine</div>
            <div class="valeur">{{ mru($caSemaine) }}</div>
            <div class="detail">Depuis lundi</div>
        </div>
        <div class="card tuile">
            <div class="label">Ce mois</div>
            <div class="valeur">{{ mru($caMois) }}</div>
            <div class="detail">{{ ucfirst($mois) }}</div>
        </div>
    </div>

    {{-- Commandes à retirer --}}
    <div class="card mt">
        <div class="entete" style="margin-bottom: 8px;">
            <h2 style="margin: 0;">Commandes à retirer aujourd'hui et demain</h2>
            <a href="{{ route('commandes.create') }}" class="btn btn-2 btn-sm">+ Nouvelle commande</a>
        </div>
        @if ($commandes->isEmpty())
            <p class="muted" style="margin: 0;">Aucune commande à retirer d'ici demain.</p>
        @else
            <table>
                <tbody>
                    @foreach ($commandes as $commande)
                        <tr>
                            <td class="nowrap">@include('commandes._quand')</td>
                            <td><strong>{{ $commande->client }}</strong> <span class="muted">{{ $commande->telephone }}</span></td>
                            <td>{{ \Illuminate\Support\Str::limit($commande->description, 60) }}</td>
                            <td class="right nowrap">{{ $commande->reste > 0 ? 'Reste '.mru($commande->reste) : '✓ Payé' }}</td>
                            <td>@include('commandes._statut')</td>
                            <td class="right"><a href="{{ route('commandes.show', $commande) }}" class="btn btn-2 btn-sm">Voir</a></td>
                        </tr>
                    @endforeach
                </tbody>
            </table>
        @endif
    </div>

    <div class="grille g-2 mt">
        {{-- Bénéfice simple du mois --}}
        <div class="card">
            <h2>Bénéfice simple de {{ $mois }}</h2>
            <table>
                <tbody>
                    <tr><td>Ventes</td><td class="right nowrap">{{ mru($caMois) }}</td></tr>
                    <tr><td>− Achats <span class="muted">({{ $nbAchatsMois }}) · <a href="{{ route('achats.index') }}">voir</a></span></td><td class="right nowrap">− {{ mru($achatsMois) }}</td></tr>
                    <tr><td>− Dépenses <span class="muted">· <a href="{{ route('depenses.index') }}">voir</a></span></td><td class="right nowrap">− {{ mru($depensesMois) }}</td></tr>
                    <tr style="border-top: 2px solid var(--texte);">
                        <td><strong>{{ $benefice >= 0 ? 'Bénéfice' : 'Perte' }}</strong></td>
                        <td class="right nowrap" style="font-size: 1.3rem; color: {{ $benefice >= 0 ? 'var(--vert)' : 'var(--rouge)' }};">
                            <strong>{{ $benefice >= 0 ? '▲' : '▼ −' }} {{ mru(abs($benefice)) }}</strong>
                        </td>
                    </tr>
                </tbody>
            </table>
            <p class="muted" style="font-size: .85rem; margin-bottom: 0;">Calcul simple : ventes encaissées moins achats et dépenses du mois (même non payés).</p>
        </div>

        {{-- Dettes fournisseurs --}}
        <div class="card">
            <h2>À payer aux fournisseurs : {{ mru($totalDettes) }}</h2>
            @if ($dettes->isEmpty())
                <p class="muted">Aucune dette : tous les achats sont payés.</p>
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
            <h2>Chiffre d'affaires des 7 derniers jours</h2>
            @if (array_sum(array_column($jours, 'total')) === 0)
                <p class="muted">Aucune vente ces 7 derniers jours. Le graphique apparaîtra dès la première vente.</p>
            @else
            <div class="max-label">Jour le plus haut : {{ mru($maxJour > 1 ? $maxJour : 0) }}</div>
            <div class="colonnes" role="list" aria-label="Chiffre d'affaires par jour">
                @foreach ($jours as $jour)
                    <div class="colonne" role="listitem" tabindex="0"
                         aria-label="{{ $jour['long'] }} : {{ mru($jour['total']) }}, {{ $jour['nombre'] }} vente(s)">
                        <div class="barre" style="height: {{ round($jour['total'] * 100 / $maxJour, 1) }}%"></div>
                        <div class="bulle"><strong>{{ ucfirst($jour['long']) }}</strong><br>{{ mru($jour['total']) }} · {{ $jour['nombre'] }} vente(s)</div>
                    </div>
                @endforeach
            </div>
            <div class="jours" aria-hidden="true">
                @foreach ($jours as $jour)
                    <div @if ($loop->last) style="font-weight: 600; color: var(--texte);" @endif>{{ $jour['court'] }}</div>
                @endforeach
            </div>
            <details class="tableau">
                <summary>Voir le tableau</summary>
                <table class="mt">
                    <thead><tr><th>Jour</th><th class="right">Ventes</th><th class="right">Chiffre d'affaires</th></tr></thead>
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
            <h2>Meilleures ventes du mois</h2>
            @if ($meilleures->isEmpty())
                <p class="muted">Pas encore de ventes ce mois-ci.</p>
            @else
                @php($maxQte = max(1, (int) $meilleures->max('quantite')))
                <ul class="hbarres">
                    @foreach ($meilleures as $produit)
                        <li title="{{ $produit->nom }} : {{ $produit->quantite }} vendu(s), {{ mru((int) $produit->montant) }}">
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
            <h2>Encaissements d'aujourd'hui par mode de paiement</h2>
            @if (empty($paiements))
                <p class="muted">Aucune vente aujourd'hui.</p>
            @else
                @php($maxPaiement = max(1, max(array_column($paiements, 'total'))))
                <ul class="hbarres">
                    @foreach ($paiements as $p)
                        <li title="{{ $p['libelle'] }} : {{ mru($p['total']) }}, {{ $p['nombre'] }} vente(s)">
                            <span class="nom">{{ $p['libelle'] }}</span>
                            <span class="piste">
                                <span class="barre" style="width: {{ round($p['total'] * 100 / $maxPaiement * 0.6, 1) }}%"></span>
                                <span class="val">{{ mru($p['total']) }} · {{ $p['nombre'] }} vente(s)</span>
                            </span>
                        </li>
                    @endforeach
                </ul>
            @endif
            <p class="mt" style="margin-bottom: 0;"><a href="{{ route('ventes.index') }}">Voir la clôture de caisse →</a></p>
        </div>

        {{-- Dernières ventes --}}
        <div class="card">
            <h2>Dernières ventes</h2>
            @if ($dernieres->isEmpty())
                <p class="muted">Aucune vente enregistrée.</p>
            @else
                <table>
                    <tbody>
                        @foreach ($dernieres as $vente)
                            <tr>
                                <td><a href="{{ route('ventes.show', $vente) }}">N° {{ $vente->id }}</a></td>
                                <td class="muted">{{ $vente->created_at->isToday() ? $vente->created_at->format('H:i') : $vente->created_at->format('d/m H:i') }}</td>
                                <td class="muted">{{ (int) $vente->lignes_sum_quantite }} article(s) · {{ $vente->mode_paiement_libelle }}</td>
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
            <h2>Production d'aujourd'hui</h2>
            @if (! $production['saisie'])
                <p class="muted">La production du jour n'est pas encore saisie.</p>
                <a href="{{ route('production.index') }}" class="btn btn-2 btn-sm">Saisir la production</a>
            @else
                <table>
                    <tbody>
                        <tr><td>Pièces produites</td><td class="right"><strong>{{ $production['produite'] }}</strong></td></tr>
                        <tr><td>Invendus en fin de journée</td><td class="right"><strong>{{ $production['invendus'] }}</strong></td></tr>
                        <tr><td>Pertes (jetés ou abîmés)</td><td class="right nowrap"><strong>{{ mru($production['pertes']) }}</strong></td></tr>
                    </tbody>
                </table>
                <p class="mt" style="margin-bottom: 0;"><a href="{{ route('production.index') }}">Voir la production du jour →</a></p>
            @endif
        </div>

        {{-- Pertes du mois --}}
        <div class="card">
            <h2>Pertes du mois : {{ mru($totalPertesMois) }}</h2>
            @if ($pertesMois->isEmpty())
                <p class="muted">Aucune perte saisie ce mois-ci.</p>
            @else
                @php($maxPerte = max(1, (int) $pertesMois->max('valeur')))
                <ul class="hbarres">
                    @foreach ($pertesMois as $perte)
                        <li title="{{ $perte['nom'] }} : {{ $perte['quantite'] }} pièce(s), {{ mru($perte['valeur']) }}">
                            <span class="nom">{{ $perte['nom'] }}</span>
                            <span class="piste">
                                <span class="barre" style="width: {{ round($perte['valeur'] * 100 / $maxPerte * 0.6, 1) }}%"></span>
                                <span class="val">{{ mru($perte['valeur']) }} · {{ $perte['quantite'] }} pièce(s)</span>
                            </span>
                        </li>
                    @endforeach
                </ul>
            @endif
        </div>
    </div>
@endsection
