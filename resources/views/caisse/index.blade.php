@extends('layouts.app')

@section('title', __('Caisse'))

@section('content')
    <div class="entete">
        <div>
            <h1>{{ __('Caisse') }}</h1>
            <p>{{ __("Touchez un produit pour l'ajouter au panier.") }}</p>
        </div>
    </div>

    @if ($errors->any())
        <div class="flash erreur">{{ $errors->first() }}</div>
    @endif

    @if ($produits->isEmpty())
        <div class="card">
            <p class="muted">{!! __('Aucun produit actif. :lien pour commencer à vendre.', ['lien' => '<a href="'.e(route('produits.create')).'">'.e(__('Ajoutez des produits')).'</a>']) !!}</p>
        </div>
    @else
        <div class="caisse">
            <div>
                @if ($categories->isNotEmpty())
                    <div class="onglets" id="onglets">
                        <button type="button" class="actif" data-categorie="">{{ __('Tout') }}</button>
                        @foreach ($categories as $categorie)
                            <button type="button" data-categorie="{{ $categorie->id }}">{{ $categorie->nom }}</button>
                        @endforeach
                    </div>
                @endif

                <div class="produits" id="produits">
                    @foreach ($produits as $produit)
                        <button type="button" class="produit"
                                data-id="{{ $produit->id }}" data-nom="{{ $produit->nom }}"
                                data-prix="{{ $produit->prix }}" data-categorie="{{ $produit->categorie_id }}">
                            <div class="p-nom">{{ $produit->nom }}</div>
                            <div class="p-prix">{{ mru($produit->prix) }}</div>
                        </button>
                    @endforeach
                </div>
            </div>

            <form method="POST" action="{{ route('caisse.store') }}" class="card panier" id="form-caisse">
                @csrf
                <h2>{{ __('Panier') }}</h2>
                <p class="muted" id="panier-vide">{{ __('Le panier est vide.') }}</p>
                <table id="panier-table" hidden>
                    <tbody id="panier-lignes"></tbody>
                </table>
                <div id="champs-lignes"></div>

                <div class="total-caisse"><span>{{ __('Total') }}</span><span id="total">0 MRU</span></div>

                <div class="modes">
                    @foreach (\App\Models\Vente::MODES_PAIEMENT as $code => $libelle)
                        <label><input type="radio" name="mode_paiement" value="{{ $code }}" @checked(old('mode_paiement', 'especes') === $code)> <span>{{ __($libelle) }}</span></label>
                    @endforeach
                </div>

                <div id="bloc-especes">
                    <label for="montant_recu">{{ __('Montant reçu (MRU)') }}</label>
                    <input id="montant_recu" type="number" name="montant_recu" min="0" step="1" placeholder="{{ __('Vide = montant exact') }}" value="{{ old('montant_recu') }}">
                    <div class="rendu"><span>{{ __('Monnaie à rendre') }}</span><strong id="rendu">0 MRU</strong></div>
                </div>

                <button type="submit" class="btn btn-lg mt" id="valider" disabled>{{ __('Valider la vente') }}</button>
                <button type="button" class="btn btn-2 btn-sm mt" id="vider">{{ __('Vider le panier') }}</button>
            </form>
        </div>
    @endif
@endsection

@push('scripts')
<script>
(function () {
    const form = document.getElementById('form-caisse');
    if (!form) return;

    const panier = new Map(); // id -> {nom, prix, quantite}
    const iso = @js(nombre('|')).split('|'); // isole le nombre en arabe
    const fmt = n => iso[0] + n.toLocaleString('fr-FR').replace(/ | /g, ' ') + iso[1] + ' ' + @js(__('MRU'));
    const $ = id => document.getElementById(id);
    const txt = {
        retirer: @js(__('Retirer un')),
        ajouter: @js(__('Ajouter un')),
        insuffisant: @js(__('Montant insuffisant')),
    };

    function total() {
        let t = 0;
        panier.forEach(l => t += l.prix * l.quantite);
        return t;
    }

    function afficher() {
        const lignes = $('panier-lignes'), champs = $('champs-lignes');
        lignes.innerHTML = ''; champs.innerHTML = '';
        let i = 0;
        panier.forEach((l, id) => {
            const tr = document.createElement('tr');
            tr.innerHTML = `<td></td>
                <td class="nowrap"><span class="qte">
                    <button type="button" data-moins="${id}" aria-label="${txt.retirer}">−</button>
                    <strong>${l.quantite}</strong>
                    <button type="button" data-plus="${id}" aria-label="${txt.ajouter}">+</button>
                </span></td>
                <td class="right nowrap">${fmt(l.prix * l.quantite)}</td>`;
            tr.firstElementChild.textContent = l.nom;
            lignes.appendChild(tr);
            champs.insertAdjacentHTML('beforeend',
                `<input type="hidden" name="lignes[${i}][produit_id]" value="${id}">
                 <input type="hidden" name="lignes[${i}][quantite]" value="${l.quantite}">`);
            i++;
        });
        const vide = panier.size === 0;
        $('panier-vide').hidden = !vide;
        $('panier-table').hidden = vide;
        $('valider').disabled = vide;
        $('total').textContent = fmt(total());
        calculerRendu();
    }

    function calculerRendu() {
        const recu = parseInt($('montant_recu').value, 10);
        const rendu = isNaN(recu) ? 0 : recu - total();
        $('rendu').textContent = rendu < 0 ? txt.insuffisant : fmt(rendu);
    }

    function modeEspeces() {
        const mode = form.querySelector('input[name=mode_paiement]:checked');
        $('bloc-especes').hidden = !mode || mode.value !== 'especes';
    }

    document.getElementById('produits').addEventListener('click', e => {
        const b = e.target.closest('.produit');
        if (!b) return;
        const id = b.dataset.id;
        const l = panier.get(id) || {nom: b.dataset.nom, prix: parseInt(b.dataset.prix, 10), quantite: 0};
        l.quantite++;
        panier.set(id, l);
        afficher();
    });

    $('panier-lignes').addEventListener('click', e => {
        const plus = e.target.dataset.plus, moins = e.target.dataset.moins;
        if (plus) panier.get(plus).quantite++;
        if (moins) {
            const l = panier.get(moins);
            if (--l.quantite <= 0) panier.delete(moins);
        }
        afficher();
    });

    const onglets = document.getElementById('onglets');
    if (onglets) onglets.addEventListener('click', e => {
        const b = e.target.closest('button');
        if (!b) return;
        onglets.querySelectorAll('button').forEach(x => x.classList.toggle('actif', x === b));
        document.querySelectorAll('.produit').forEach(p => {
            p.hidden = b.dataset.categorie !== '' && p.dataset.categorie !== b.dataset.categorie;
        });
    });

    $('vider').addEventListener('click', () => { panier.clear(); $('montant_recu').value = ''; afficher(); });
    $('montant_recu').addEventListener('input', calculerRendu);
    form.querySelectorAll('input[name=mode_paiement]').forEach(r => r.addEventListener('change', modeEspeces));
    form.addEventListener('submit', () => { $('valider').disabled = true; }); // évite le double clic

    modeEspeces();
    afficher();
})();
</script>
@endpush
