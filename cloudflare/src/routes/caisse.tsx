/** @jsxImportSource hono/jsx */
// Caisse (équivalent de CaisseController et caisse/index.blade.php).
import { Hono } from 'hono';
import { raw } from 'hono/html';
import type { Env } from '../types';
import type { Traduire } from '../lib/i18n';
import { lireFormulaire, old, refuser, rediriger, valider } from '../lib/formulaire';
import { maintenant, mru, nombre } from '../lib/format';
import { ErreurValidation, libelleMode, MODES_PAIEMENT } from '../lib/modeles';
import { js, page } from '../views/layout';

const app = new Hono<Env>();

const echapper = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** Texte traduit avec un lien en paramètre (équivalent de {!! __('… :lien …', [...]) !!}). */
function texteAvecLien(t: Traduire, cle: string, param: string, href: string, texte: string) {
    const html = echapper(t(cle, { [param]: '\u0000' })).replace('\u0000', `<a href="${echapper(href)}">${echapper(texte)}</a>`);
    return raw(html);
}

type Produit = { id: number; nom: string; prix: number; categorie_id: number | null };

app.get('/caisse', async (c) => {
    const t = c.var.t;
    const locale = c.var.locale;
    const db = c.env.DB;

    const [produitsR, categoriesR] = await db.batch<any>([
        db.prepare('SELECT id, nom, prix, categorie_id FROM produits WHERE actif = 1 ORDER BY nom'),
        db.prepare(
            'SELECT id, nom FROM categories WHERE id IN (SELECT categorie_id FROM produits WHERE actif = 1 AND categorie_id IS NOT NULL) ORDER BY nom',
        ),
    ]);
    const produits = produitsR.results as Produit[];
    const categories = categoriesR.results as { id: number; nom: string }[];
    const premiereErreur = Object.values(c.var.errors)[0];

    const script = `
(function () {
    const form = document.getElementById('form-caisse');
    if (!form) return;

    const panier = new Map(); // id -> {nom, prix, quantite}
    const iso = ${js(nombre('|', locale))}.split('|'); // isole le nombre en arabe
    const fmt = n => iso[0] + n.toLocaleString('fr-FR').replace(/\\u202f|\\u00a0/g, ' ') + iso[1] + ' ' + ${js(t('MRU'))};
    const $ = id => document.getElementById(id);
    const txt = {
        retirer: ${js(t('Retirer un'))},
        ajouter: ${js(t('Ajouter un'))},
        insuffisant: ${js(t('Montant insuffisant'))},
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
            tr.innerHTML = \`<td></td>
                <td class="nowrap"><span class="qte">
                    <button type="button" data-moins="\${id}" aria-label="\${txt.retirer}">−</button>
                    <strong>\${l.quantite}</strong>
                    <button type="button" data-plus="\${id}" aria-label="\${txt.ajouter}">+</button>
                </span></td>
                <td class="right nowrap">\${fmt(l.prix * l.quantite)}</td>\`;
            tr.firstElementChild.textContent = l.nom;
            lignes.appendChild(tr);
            champs.insertAdjacentHTML('beforeend',
                \`<input type="hidden" name="lignes[\${i}][produit_id]" value="\${id}">
                 <input type="hidden" name="lignes[\${i}][quantite]" value="\${l.quantite}">\`);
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
`;

    return page(
        c,
        t('Caisse'),
        <>
            <div class="entete">
                <div>
                    <h1>{t('Caisse')}</h1>
                    <p>{t("Touchez un produit pour l'ajouter au panier.")}</p>
                </div>
            </div>

            {premiereErreur && <div class="flash erreur">{premiereErreur}</div>}

            {produits.length === 0 ? (
                <div class="card">
                    <p class="muted">
                        {texteAvecLien(t, 'Aucun produit actif. :lien pour commencer à vendre.', 'lien', '/produits/create', t('Ajoutez des produits'))}
                    </p>
                </div>
            ) : (
                <div class="caisse">
                    <div>
                        {categories.length > 0 && (
                            <div class="onglets" id="onglets">
                                <button type="button" class="actif" data-categorie="">
                                    {t('Tout')}
                                </button>
                                {categories.map((categorie) => (
                                    <button type="button" data-categorie={String(categorie.id)}>
                                        {categorie.nom}
                                    </button>
                                ))}
                            </div>
                        )}

                        <div class="produits" id="produits">
                            {produits.map((produit) => (
                                <button
                                    type="button"
                                    class="produit"
                                    data-id={String(produit.id)}
                                    data-nom={produit.nom}
                                    data-prix={String(produit.prix)}
                                    data-categorie={produit.categorie_id === null ? '' : String(produit.categorie_id)}
                                >
                                    <div class="p-nom">{produit.nom}</div>
                                    <div class="p-prix">{mru(produit.prix, locale)}</div>
                                </button>
                            ))}
                        </div>
                    </div>

                    <form method="post" action="/caisse" class="card panier" id="form-caisse">
                        <h2>{t('Panier')}</h2>
                        <p class="muted" id="panier-vide">
                            {t('Le panier est vide.')}
                        </p>
                        <table id="panier-table" hidden>
                            <tbody id="panier-lignes"></tbody>
                        </table>
                        <div id="champs-lignes"></div>

                        <div class="total-caisse">
                            <span>{t('Total')}</span>
                            <span id="total">0 MRU</span>
                        </div>

                        <div class="modes">
                            {Object.keys(MODES_PAIEMENT).map((code) => (
                                <label>
                                    <input type="radio" name="mode_paiement" value={code} checked={old(c, 'mode_paiement', 'especes') === code} />{' '}
                                    <span>{libelleMode(code, t)}</span>
                                </label>
                            ))}
                        </div>

                        <div id="bloc-especes">
                            <label for="montant_recu">{t('Montant reçu (MRU)')}</label>
                            <input
                                id="montant_recu"
                                type="number"
                                name="montant_recu"
                                min="0"
                                step="1"
                                placeholder={t('Vide = montant exact')}
                                value={old(c, 'montant_recu')}
                            />
                            <div class="rendu">
                                <span>{t('Monnaie à rendre')}</span>
                                <strong id="rendu">0 MRU</strong>
                            </div>
                        </div>

                        <button type="submit" class="btn btn-lg mt" id="valider" disabled>
                            {t('Valider la vente')}
                        </button>
                        <button type="button" class="btn btn-2 btn-sm mt" id="vider">
                            {t('Vider le panier')}
                        </button>
                    </form>
                </div>
            )}
        </>,
        script,
    );
});

app.post('/caisse', async (c) => {
    const t = c.var.t;
    const locale = c.var.locale;
    const db = c.env.DB;
    const saisie = await lireFormulaire(c);

    const v = await valider(c, saisie, {
        lignes: 'required|array|min:1',
        'lignes.*.produit_id': 'required|integer',
        'lignes.*.quantite': 'required|integer|min:1|max:1000',
        mode_paiement: 'required|in:' + Object.keys(MODES_PAIEMENT).join(','),
        montant_recu: 'nullable|integer|min:0',
    });
    if (!v.ok) {
        const errors = { ...v.errors };
        // Message personnalisé : 'lignes.required' => __('Le panier est vide.')
        const lignes = saisie.lignes;
        if (errors.lignes && (lignes === null || lignes === undefined || (Array.isArray(lignes) && lignes.length === 0))) {
            errors.lignes = t('Le panier est vide.');
        }
        return refuser(c, errors, saisie);
    }
    const data = v.data;

    // Regrouper les quantités par produit
    const quantites = new Map<number, number>();
    for (const ligne of data.lignes as { produit_id: string; quantite: string }[]) {
        const id = Number(ligne.produit_id);
        quantites.set(id, (quantites.get(id) ?? 0) + Number(ligne.quantite));
    }

    // Les prix viennent toujours de la base, jamais du navigateur
    const ids = [...quantites.keys()];
    const { results } = await db
        .prepare(`SELECT id, nom, prix FROM produits WHERE actif = 1 AND id IN (${ids.map(() => '?').join(', ')})`)
        .bind(...ids)
        .all<{ id: number; nom: string; prix: number }>();
    const produits = new Map(results.map((p) => [p.id, p]));
    if (produits.size !== quantites.size) {
        throw new ErreurValidation({ lignes: t("Un produit du panier n'est plus disponible. Rechargez la caisse.") }, saisie);
    }

    let total = 0;
    for (const [id, quantite] of quantites) total += produits.get(id)!.prix * quantite;

    let montantRecu: number | null = null;
    if (data.mode_paiement === 'especes') {
        montantRecu = data.montant_recu === null || data.montant_recu === undefined ? total : Number(data.montant_recu); // vide = montant exact
        if (montantRecu < total) {
            throw new ErreurValidation(
                { montant_recu: t('Le montant reçu est inférieur au total (:total).', { total: mru(total, locale) }) },
                saisie,
            );
        }
    }

    // Vente et lignes dans une seule transaction (batch D1)
    const now = maintenant();
    const instructions = [
        db
            .prepare('INSERT INTO ventes (user_id, total, mode_paiement, montant_recu, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?) RETURNING id')
            .bind(c.var.user!.id, total, data.mode_paiement, montantRecu, now, now),
        ...[...quantites].map(([id, quantite]) => {
            const p = produits.get(id)!;
            return db
                .prepare(
                    `INSERT INTO vente_lignes (vente_id, produit_id, nom, prix_unitaire, quantite, total, created_at, updated_at)
                     VALUES ((SELECT MAX(id) FROM ventes), ?, ?, ?, ?, ?, ?, ?)`,
                )
                .bind(p.id, p.nom, p.prix, quantite, p.prix * quantite, now, now);
        }),
    ];
    const resultats = await db.batch<{ id: number }>(instructions);
    const venteId = resultats[0].results[0].id;

    let message = t('Vente enregistrée : :total.', { total: mru(total, locale) });
    const monnaie = montantRecu === null ? null : montantRecu - total;
    if (monnaie) message += ' ' + t('Monnaie à rendre : :monnaie.', { monnaie: mru(monnaie, locale) });

    return rediriger(c, `/ventes/${venteId}`, message);
});

export default app;
