@extends('layouts.app')

@section('title', 'Nouvel achat')

@section('content')
    <div class="entete">
        <div>
            <h1>Nouvel achat</h1>
            <p><a href="{{ route('achats.index') }}">← Retour aux achats</a></p>
        </div>
    </div>

    @if ($errors->any())
        <div class="flash erreur">{{ $errors->first() }}</div>
    @endif

    <form method="POST" action="{{ route('achats.store') }}" id="form-achat">
        @csrf
        <div class="grille" style="grid-template-columns: minmax(0, 2fr) minmax(0, 1fr); align-items: start;">
            <div class="card">
                <div class="grille g-2">
                    <div>
                        <label for="fournisseur_id">Fournisseur</label>
                        <select id="fournisseur_id" name="fournisseur_id">
                            <option value="">— Choisir —</option>
                            @foreach ($fournisseurs as $f)
                                <option value="{{ $f->id }}" @selected(old('fournisseur_id', $fournisseurChoisi) == $f->id)>{{ $f->nom }}</option>
                            @endforeach
                        </select>
                        <input type="text" name="nouveau_fournisseur" value="{{ old('nouveau_fournisseur') }}" placeholder="ou nom d'un nouveau fournisseur" aria-label="Nouveau fournisseur" style="margin-top: 6px;">
                    </div>
                    <div>
                        <label for="date">Date</label>
                        <input id="date" type="date" name="date" value="{{ old('date', now()->format('Y-m-d')) }}" max="{{ now()->format('Y-m-d') }}" required>
                    </div>
                </div>

                <h2 class="mt">Ce qui a été acheté</h2>
                <table class="saisie">
                    <thead>
                        <tr><th>Matière (entre dans le stock)</th><th>ou autre chose</th><th class="right">Quantité</th><th class="right">Montant (MRU)</th><th></th></tr>
                    </thead>
                    <tbody id="lignes"></tbody>
                </table>
                <button type="button" class="btn btn-2 btn-sm mt" id="ajouter">+ Ajouter une ligne</button>
                @if ($matieres->isEmpty())
                    <p class="muted" style="font-size: .9rem;">Pour que la farine, le sucre… entrent dans le stock, <a href="{{ route('stock.create') }}">créez d'abord les matières premières</a>.</p>
                @endif

                <label for="note">Note (facultatif)</label>
                <input id="note" type="text" name="note" value="{{ old('note') }}" maxlength="255" placeholder="Exemple : numéro de facture">
            </div>

            <div class="card panier">
                <h2>Paiement</h2>
                <div class="total-caisse"><span>Total</span><span id="total">0 MRU</span></div>
                <label for="paye_maintenant">Payé maintenant (MRU)</label>
                <input id="paye_maintenant" type="number" name="paye_maintenant" min="0" step="1" value="{{ old('paye_maintenant') }}" placeholder="0 = tout à crédit">
                <button type="button" class="btn btn-2 btn-sm mt" id="tout-payer">Tout payer</button>
                <div class="rendu"><span>Reste à payer</span><strong id="reste">0 MRU</strong></div>
                <button class="btn btn-lg mt">Enregistrer l'achat</button>
            </div>
        </div>
    </form>

    <template id="modele-ligne">
        <tr>
            <td>
                <select data-champ="matiere_id" aria-label="Matière">
                    <option value="">—</option>
                    @foreach ($matieres as $m)
                        <option value="{{ $m->id }}" data-unite="{{ $m->unite }}">{{ $m->nom }} ({{ $m->unite }})</option>
                    @endforeach
                </select>
            </td>
            <td><input type="text" data-champ="designation" placeholder="Emballages, réparation…" aria-label="Désignation"></td>
            <td class="right"><input type="number" data-champ="quantite" min="0" step="any" class="qte-saisie" aria-label="Quantité"></td>
            <td class="right"><input type="number" data-champ="montant" min="0" step="1" class="qte-saisie" style="width: 110px;" required aria-label="Montant"></td>
            <td><button type="button" class="btn btn-2 btn-sm" data-retirer aria-label="Retirer la ligne">✕</button></td>
        </tr>
    </template>
@endsection

@push('scripts')
<script>
(function () {
    const corps = document.getElementById('lignes');
    const modele = document.getElementById('modele-ligne');
    const fmt = n => n.toLocaleString('fr-FR').replace(/ | /g, ' ') + ' MRU';
    const anciennes = @json(old('lignes', []));
    let index = 0;

    function ajouter(valeurs = {}) {
        const ligne = modele.content.firstElementChild.cloneNode(true);
        ligne.querySelectorAll('[data-champ]').forEach(champ => {
            champ.name = `lignes[${index}][${champ.dataset.champ}]`;
            if (valeurs[champ.dataset.champ] !== undefined && valeurs[champ.dataset.champ] !== null) {
                champ.value = valeurs[champ.dataset.champ];
            }
        });
        index++;
        corps.appendChild(ligne);
        majLigne(ligne);
        calculer();
    }

    // Une matière choisie : la désignation n'est plus utile, la quantité devient obligatoire
    function majLigne(ligne) {
        const matiere = ligne.querySelector('[data-champ=matiere_id]');
        const designation = ligne.querySelector('[data-champ=designation]');
        const quantite = ligne.querySelector('[data-champ=quantite]');
        const choisie = matiere.value !== '';
        designation.disabled = choisie;
        if (choisie) designation.value = '';
        quantite.required = choisie;
        quantite.placeholder = choisie ? matiere.selectedOptions[0].dataset.unite : '';
    }

    function total() {
        let t = 0;
        corps.querySelectorAll('[data-champ=montant]').forEach(c => t += parseInt(c.value, 10) || 0);
        return t;
    }

    function calculer() {
        const t = total();
        const paye = parseInt(document.getElementById('paye_maintenant').value, 10) || 0;
        document.getElementById('total').textContent = fmt(t);
        document.getElementById('reste').textContent = paye > t ? 'Plus que le total !' : fmt(t - paye);
    }

    corps.addEventListener('change', e => { if (e.target.dataset.champ === 'matiere_id') majLigne(e.target.closest('tr')); });
    corps.addEventListener('input', calculer);
    corps.addEventListener('click', e => {
        if (!e.target.hasAttribute('data-retirer')) return;
        if (corps.children.length > 1) e.target.closest('tr').remove();
        calculer();
    });
    document.getElementById('ajouter').addEventListener('click', () => ajouter());
    document.getElementById('paye_maintenant').addEventListener('input', calculer);
    document.getElementById('tout-payer').addEventListener('click', () => {
        document.getElementById('paye_maintenant').value = total();
        calculer();
    });

    if (Object.keys(anciennes).length) Object.values(anciennes).forEach(ajouter);
    else ajouter();
})();
</script>
@endpush
