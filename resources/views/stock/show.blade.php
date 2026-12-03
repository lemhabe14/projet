@extends('layouts.app')

@section('title', $matiere->nom)

@section('content')
    <div class="entete">
        <div>
            <h1>{{ $matiere->nom }}</h1>
            <p><a href="{{ route('stock.index') }}">← Retour au stock</a></p>
        </div>
        <a href="{{ route('stock.edit', $matiere) }}" class="btn btn-2">Modifier</a>
    </div>

    @if ($errors->any())
        <div class="flash erreur">{{ $errors->first() }}</div>
    @endif

    <div class="grille g-4">
        <div class="card tuile">
            <div class="label">En stock</div>
            <div class="valeur">{{ qte($matiere->stock) }} {{ $matiere->unite }}</div>
            <div class="detail">@include('stock._etat')</div>
        </div>
        <div class="card tuile">
            <div class="label">Seuil d'alerte</div>
            <div class="valeur">{{ $matiere->seuil_alerte !== null ? qte($matiere->seuil_alerte).' '.$matiere->unite : '—' }}</div>
            <div class="detail">{{ $matiere->seuil_alerte === null ? 'Pas de seuil : alerte seulement à 0' : 'Alerte à ce niveau ou en dessous' }}</div>
        </div>
    </div>

    <div class="grille g-2 mt" style="align-items: start;">
        <div class="card">
            <h2>Entrée ou sortie</h2>
            <form method="POST" action="{{ route('stock.mouvement', $matiere) }}">
                @csrf
                <div class="modes" style="grid-template-columns: repeat(2, 1fr);">
                    <label><input type="radio" name="type" value="sortie" @checked(old('type', 'sortie') === 'sortie')> <span>− Sortie (utilisé)</span></label>
                    <label><input type="radio" name="type" value="entree" @checked(old('type') === 'entree')> <span>+ Entrée (reçu)</span></label>
                </div>
                <label for="quantite">Quantité ({{ $matiere->unite }})</label>
                <input id="quantite" type="number" name="quantite" min="0" step="any" required>
                <label for="note">Note (facultatif)</label>
                <input id="note" type="text" name="note" maxlength="255" placeholder="Exemple : livraison du fournisseur">
                <button class="btn mt">Enregistrer</button>
            </form>
        </div>

        <div class="card">
            <h2>Inventaire</h2>
            <p class="muted" style="margin-top: 0;">Après avoir compté le stock réel, saisissez la quantité trouvée. Le stock sera corrigé et la différence notée dans l'historique.</p>
            <form method="POST" action="{{ route('stock.mouvement', $matiere) }}">
                @csrf
                <input type="hidden" name="type" value="inventaire">
                <label for="compte">Quantité comptée ({{ $matiere->unite }})</label>
                <input id="compte" type="number" name="quantite" min="0" step="any" required>
                <button class="btn btn-2 mt">Corriger le stock</button>
            </form>
        </div>
    </div>

    <div class="card mt">
        <h2>Historique</h2>
        @if ($mouvements->isEmpty())
            <p class="muted">Aucun mouvement.</p>
        @else
            <table>
                <thead>
                    <tr><th>Date</th><th>Type</th><th class="right">Variation</th><th class="right">Stock après</th><th>Note</th><th>Par</th></tr>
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
                <p class="muted" style="font-size: .9rem;">Seuls les 100 derniers mouvements sont affichés.</p>
            @endif
        @endif
    </div>
@endsection
