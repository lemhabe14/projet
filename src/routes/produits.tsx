/** @jsxImportSource hono/jsx */
// Produits.
import { Hono } from 'hono';
import type { Context } from 'hono';
import { raw } from 'hono/html';
import type { Env } from '../types';
import { lireFormulaire, old, rediriger, refuser, valider, type Saisie } from '../lib/formulaire';
import { mru, maintenant, qte } from '../lib/format';
import { Erreur, Methode, js, page } from '../views/layout';

const app = new Hono<Env>();

type Produit = {
    id: number;
    categorie_id: number | null;
    nom: string;
    prix: number;
    actif: number;
    categorie_nom?: string | null;
    recette_count?: number;
};
type Categorie = { id: number; nom: string };
type MatiereChoix = { id: number; nom: string; unite: string; stock: number };
type LigneRecette = { matiere_id: number | string | null; quantite: number | string | null };

/** Échappe un texte pour l'insérer dans du HTML brut (équivalent de e()). */
const e = (s: string) =>
    s.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' })[ch]!);

/** Comme $request->boolean() : « 1 », « true », « on », « yes » valent vrai. */
const booleen = (v: unknown) => ['1', 'true', 'on', 'yes'].includes(String(v ?? '').toLowerCase());

async function categories(c: Context<Env>) {
    const { results } = await c.env.DB.prepare('SELECT id, nom FROM categories ORDER BY nom').all<Categorie>();
    return results;
}

async function matieres(c: Context<Env>) {
    const { results } = await c.env.DB.prepare('SELECT id, nom, unite, stock FROM matieres ORDER BY nom').all<MatiereChoix>();
    return results;
}

/** Nombre sans zéros inutiles, avec un point (pour la valeur d'un champ number). */
const brut = (n: number) => String(Math.round(n * 1000) / 1000);

/** Recette : ajouter / retirer une ligne, afficher l'unité de la matière choisie. */
const SCRIPT_RECETTE = `(function () {
    var lignes = document.getElementById('recette-lignes');
    var modele = document.getElementById('recette-modele');
    if (!lignes || !modele) return;
    var compteur = lignes.children.length + 1000;
    function unite(ligne) {
        var choix = ligne.querySelector('select').selectedOptions[0];
        ligne.querySelector('.unite').textContent = choix && choix.dataset.unite ? choix.dataset.unite : '';
    }
    function ajouter(focus) {
        lignes.insertAdjacentHTML('beforeend', modele.innerHTML.replace(/__N__/g, compteur++));
        if (focus) lignes.lastElementChild.querySelector('select').focus();
    }
    document.getElementById('recette-ajouter').addEventListener('click', function () { ajouter(true); });
    lignes.addEventListener('change', function (e) { if (e.target.tagName === 'SELECT') unite(e.target.closest('.ligne-recette')); });
    lignes.addEventListener('click', function (e) {
        var bouton = e.target.closest('.retirer');
        if (bouton) bouton.closest('.ligne-recette').remove();
    });
    Array.prototype.forEach.call(lignes.children, unite);
    if (!lignes.children.length) ajouter(false); // une ligne vide prête à remplir
})();`;

/** Une ligne de recette : matière + quantité pour 1 pièce. */
function Ligne({ c, i, ligne, choix }: { c: Context<Env>; i: number | string; ligne: LigneRecette; choix: MatiereChoix[] }) {
    const t = c.var.t;
    return (
        <div class="ligne-recette">
            <select name={`recette[${i}][matiere_id]`} aria-label={t('Matière')}>
                <option value="">{t('— Matière —')}</option>
                {choix.map((m) => (
                    <option value={String(m.id)} data-unite={m.unite} selected={String(ligne.matiere_id ?? '') === String(m.id)}>
                        {t(':nom (:stock :unite en stock)', { nom: m.nom, stock: qte(m.stock, c.var.locale), unite: m.unite })}
                    </option>
                ))}
            </select>
            <input
                type="number"
                name={`recette[${i}][quantite]`}
                value={String(ligne.quantite ?? '')}
                min="0"
                step="any"
                inputmode="decimal"
                placeholder="0,25"
                aria-label={t('Quantité pour 1 pièce')}
            />
            <span class="unite muted"></span>
            <button type="button" class="btn btn-2 btn-sm retirer" aria-label={t('Retirer')}>
                ✕
            </button>
        </div>
    );
}

app.get('/produits', async (c) => {
    const t = c.var.t;
    const locale = c.var.locale;
    const q = (c.req.query('q') ?? '').trim();
    const cat = (c.req.query('categorie') ?? '').trim();

    const conditions: string[] = [];
    const params: unknown[] = [];
    if (cat.trim() !== '') {
        conditions.push('p.categorie_id = ?');
        params.push(parseInt(cat, 10) || 0);
    }
    if (q.trim() !== '') {
        conditions.push("p.nom LIKE ?");
        params.push(`%${q}%`);
    }
    const sql =
        'SELECT p.*, c.nom AS categorie_nom, (SELECT COUNT(*) FROM recettes r WHERE r.produit_id = p.id) AS recette_count' +
        ' FROM produits p LEFT JOIN categories c ON c.id = p.categorie_id' +
        (conditions.length ? ' WHERE ' + conditions.join(' AND ') : '') +
        ' ORDER BY p.actif DESC, p.nom';
    const { results: produits } = await c.env.DB.prepare(sql).bind(...params).all<Produit>();
    const cats = await categories(c);

    return page(
        c,
        t('Produits'),
        <>
            <div class="entete">
                <div>
                    <h1>{t('Produits')}</h1>
                    <p>{t(":nombre produit(s). Les produits inactifs n'apparaissent pas à la caisse.", { nombre: produits.length })}</p>
                </div>
                <a href="/produits/create" class="btn">
                    + {t('Nouveau produit')}
                </a>
            </div>

            <div class="card">
                <form method="get" class="inline" style="margin-bottom: 12px;">
                    <input type="text" name="q" value={q} placeholder={t('Rechercher un produit')} aria-label={t('Rechercher')} />
                    <select name="categorie" aria-label={t('Catégorie')}>
                        <option value="">{t('Toutes les catégories')}</option>
                        {cats.map((categorie) => (
                            <option value={String(categorie.id)} selected={cat !== '' && Number(cat) === categorie.id}>
                                {categorie.nom}
                            </option>
                        ))}
                    </select>
                    <button class="btn btn-2">{t('Filtrer')}</button>
                </form>

                {produits.length === 0 ? (
                    <p class="muted">
                        {raw(t('Aucun produit. :lien.', { lien: `<a href="/produits/create">${e(t('Ajouter le premier produit'))}</a>` }))}
                    </p>
                ) : (
                    <table>
                        <thead>
                            <tr>
                                <th>{t('Nom')}</th>
                                <th>{t('Catégorie')}</th>
                                <th class="right">{t('Prix')}</th>
                                <th>{t('Recette')}</th>
                                <th>{t('État')}</th>
                                <th></th>
                            </tr>
                        </thead>
                        <tbody>
                            {produits.map((produit) => (
                                <tr>
                                    <td>
                                        <strong>{produit.nom}</strong>
                                    </td>
                                    <td class="muted">{produit.categorie_nom ?? '—'}</td>
                                    <td class="right nowrap">{mru(produit.prix, locale)}</td>
                                    <td class="muted">{produit.recette_count ? t(':nombre matière(s)', { nombre: produit.recette_count }) : '—'}</td>
                                    <td>
                                        {produit.actif ? <span class="badge ok">{t('Actif')}</span> : <span class="badge">{t('Inactif')}</span>}
                                    </td>
                                    <td class="right">
                                        <a href={`/produits/${produit.id}/edit`} class="btn btn-2 btn-sm">
                                            {t('Modifier')}
                                        </a>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </div>
        </>,
    );
});

/** Formulaire d'ajout ou de modification. */
function formulaire(c: Context<Env>, produit: Produit | null, cats: Categorie[], choix: MatiereChoix[], recette: LigneRecette[]) {
    const t = c.var.t;
    const lignesRecette: LigneRecette[] = old(c, 'recette', recette) || [];
    const erreurRecette = Object.entries(c.var.errors).find(([cle]) => cle.startsWith('recette.'))?.[1];
    const existe = produit !== null;
    const p = produit ?? { id: 0, categorie_id: null, nom: '', prix: null as unknown as number, actif: 1 };
    const categorieChoisie = old(c, 'categorie_id', p.categorie_id);
    const actif = old(c, 'actif', existe ? !!p.actif : true);

    return page(
        c,
        existe ? t('Modifier un produit') : t('Nouveau produit'),
        <>
            <div class="entete">
                <div>
                    <h1>{existe ? t('Modifier « :nom »', { nom: p.nom }) : t('Nouveau produit')}</h1>
                    <p>
                        <a href="/produits">{t('← Retour aux produits')}</a>
                    </p>
                </div>
            </div>

            <div class="card" style="max-width: 520px;">
                <form method="post" action={existe ? `/produits/${p.id}` : '/produits'}>
                    {existe && <Methode m="PUT" />}

                    <label for="nom">{t('Nom')}</label>
                    <input id="nom" type="text" name="nom" value={old(c, 'nom', p.nom)} required autofocus />
                    <Erreur c={c} champ="nom" />

                    <label for="categorie_id">{t('Catégorie')}</label>
                    <select id="categorie_id" name="categorie_id">
                        <option value="">{t('— Sans catégorie —')}</option>
                        {cats.map((categorie) => (
                            <option
                                value={String(categorie.id)}
                                selected={categorieChoisie !== null && categorieChoisie !== '' && Number(categorieChoisie) === categorie.id}
                            >
                                {categorie.nom}
                            </option>
                        ))}
                    </select>
                    {cats.length === 0 && (
                        <div class="muted" style="font-size: .9rem; margin-top: 4px;">
                            <a href="/categories">{t('Créer des catégories')}</a>
                        </div>
                    )}

                    <label for="prix">{t('Prix (MRU)')}</label>
                    <input id="prix" type="number" name="prix" min="0" step="1" value={String(old(c, 'prix', p.prix) ?? '')} required />
                    <Erreur c={c} champ="prix" />

                    <label style="font-weight: normal;">
                        <input type="checkbox" name="actif" value="1" checked={!!actif} /> {t('Actif (visible à la caisse)')}
                    </label>

                    {/* Recette : relie le produit au stock */}
                    <fieldset class="recette mt">
                        <legend>{t('Recette (pour 1 pièce)')}</legend>
                        <p class="muted aide">
                            {t('Les matières du stock utilisées pour fabriquer 1 pièce. Quand vous enregistrez la production, ces quantités sont retirées du stock.')}
                        </p>
                        {erreurRecette && <div class="error">{erreurRecette}</div>}
                        {choix.length === 0 ? (
                            <p class="muted">
                                {raw(t('Aucune matière dans le stock. :lien.', { lien: `<a href="/stock/create">${e(t('Ajouter une matière'))}</a>` }))}
                            </p>
                        ) : (
                            <>
                                <div id="recette-lignes">
                                    {(Array.isArray(lignesRecette) ? lignesRecette : []).map((ligne, i) => (
                                        <Ligne c={c} i={i} ligne={ligne ?? {}} choix={choix} />
                                    ))}
                                </div>
                                <template id="recette-modele">
                                    <Ligne c={c} i="__N__" ligne={{ matiere_id: null, quantite: null }} choix={choix} />
                                </template>
                                <button type="button" class="btn btn-2 btn-sm" id="recette-ajouter">
                                    + {t('Ajouter une matière')}
                                </button>
                            </>
                        )}
                    </fieldset>

                    <div class="inline mt">
                        <button class="btn">{t('Enregistrer')}</button>
                        <a href="/produits" class="btn btn-2">
                            {t('Annuler')}
                        </a>
                    </div>
                </form>

                {existe && (
                    <form
                        method="post"
                        action={`/produits/${p.id}`}
                        class="mt"
                        onsubmit={`return confirm(${js(t("Supprimer « :nom » ? Les anciennes ventes restent dans l'historique.", { nom: p.nom }))})`}
                    >
                        <Methode m="DELETE" />
                        <button class="btn btn-danger btn-sm">{t('Supprimer ce produit')}</button>
                    </form>
                )}
            </div>
        </>,
        SCRIPT_RECETTE,
    );
}

app.get('/produits/create', async (c) => formulaire(c, null, await categories(c), await matieres(c), []));

app.get('/produits/:id{[0-9]+}/edit', async (c) => {
    const produit = await c.env.DB.prepare('SELECT * FROM produits WHERE id = ?').bind(Number(c.req.param('id'))).first<Produit>();
    if (!produit) return c.notFound();
    const { results: recette } = await c.env.DB.prepare('SELECT matiere_id, quantite FROM recettes WHERE produit_id = ? ORDER BY id')
        .bind(produit.id)
        .all<{ matiere_id: number; quantite: number }>();
    return formulaire(
        c,
        produit,
        await categories(c),
        await matieres(c),
        recette.map((r) => ({ matiere_id: r.matiere_id, quantite: brut(r.quantite) })),
    );
});

/** Règles communes à l'ajout et à la modification. */
async function validerProduit(c: Context<Env>, saisie: Saisie) {
    const t = c.var.t;
    // Les lignes de recette sans matière sont ignorées
    saisie.recette = (Array.isArray(saisie.recette) ? saisie.recette : []).filter(
        (l: any) => l && typeof l === 'object' && l.matiere_id !== null && l.matiere_id !== undefined,
    );
    const v = await valider(c, saisie, {
        nom: 'required|string|max:100',
        categorie_id: 'nullable|exists:categories,id',
        prix: 'required|integer|min:0|max:10000000',
        recette: 'array|max:30',
        'recette.*.matiere_id': 'required|integer|distinct|exists:matieres,id',
        'recette.*.quantite': 'required|numeric|gt:0|max:100000',
    });
    if (!v.ok) {
        // Messages personnalisés
        saisie.recette.forEach((l: LigneRecette, i: number) => {
            if (v.errors[`recette.${i}.matiere_id`] && saisie.recette.filter((a: LigneRecette) => String(a.matiere_id) === String(l.matiere_id)).length > 1) {
                v.errors[`recette.${i}.matiere_id`] = t('Une matière est en double dans la recette.');
            }
            if (v.errors[`recette.${i}.quantite`]) {
                const q = Number(l.quantite);
                v.errors[`recette.${i}.quantite`] =
                    l.quantite === null || l.quantite === undefined
                        ? t('Indiquez la quantité de chaque matière de la recette.')
                        : !isNaN(q) && q <= 0
                          ? t('La quantité doit être plus grande que 0.')
                          : v.errors[`recette.${i}.quantite`];
            }
        });
        return v;
    }
    return {
        ok: true as const,
        data: {
            nom: String(v.data.nom),
            categorie_id: v.data.categorie_id === null || v.data.categorie_id === undefined ? null : Number(v.data.categorie_id),
            prix: Number(v.data.prix),
            actif: booleen(saisie.actif) ? 1 : 0,
        },
        recette: (saisie.recette as LigneRecette[]).map((l) => ({
            matiere_id: Number(l.matiere_id),
            quantite: Math.round(Number(l.quantite) * 1000) / 1000,
        })),
    };
}

/**
 * Avertit (sans bloquer) si le stock actuel ne suffit pas pour fabriquer 1 pièce :
 * le produit est enregistré, mais la production sera refusée tant que le stock manque.
 */
async function avertirStock(c: Context<Env>, recette: { matiere_id: number; quantite: number }[]) {
    if (!recette.length) return;
    const t = c.var.t;
    const ids = recette.map((l) => l.matiere_id);
    const { results: mats } = await c.env.DB.prepare(`SELECT id, nom, unite, stock FROM matieres WHERE id IN (${ids.map(() => '?').join(', ')}) ORDER BY nom`)
        .bind(...ids)
        .all<MatiereChoix>();
    const manque = mats.filter((m) => recette.some((l) => l.matiere_id === m.id && l.quantite > m.stock));
    if (!manque.length) return;
    c.var.session.flash(
        'erreur',
        t("Attention : le stock ne suffit pas pour fabriquer 1 pièce : :liste. La production de ce produit sera refusée tant que le stock n'est pas suffisant.", {
            liste: manque
                .map((m) =>
                    t(':nom (il faut :besoin :unite, il reste :stock :unite)', {
                        nom: m.nom,
                        besoin: qte(recette.find((l) => l.matiere_id === m.id)!.quantite, c.var.locale),
                        stock: qte(m.stock, c.var.locale),
                        unite: m.unite,
                    }),
                )
                .join(', '),
        }),
    );
}

/** Requêtes qui enregistrent la recette d'un produit (à lancer dans un batch). */
function insererRecette(c: Context<Env>, produitId: number, recette: { matiere_id: number; quantite: number }[], now: string) {
    return recette.map((l) =>
        c.env.DB.prepare('INSERT INTO recettes (produit_id, matiere_id, quantite, created_at, updated_at) VALUES (?, ?, ?, ?, ?)').bind(
            produitId,
            l.matiere_id,
            l.quantite,
            now,
            now,
        ),
    );
}

app.post('/produits', async (c) => {
    const t = c.var.t;
    const saisie = await lireFormulaire(c);
    const v = await validerProduit(c, saisie);
    if (!v.ok) return refuser(c, v.errors, saisie, '/produits/create');
    const d = v.data;
    const now = maintenant();
    const cree = await c.env.DB.prepare(
        'INSERT INTO produits (categorie_id, nom, prix, actif, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?) RETURNING id',
    )
        .bind(d.categorie_id, d.nom, d.prix, d.actif, now, now)
        .first<{ id: number }>();
    const recette = insererRecette(c, cree!.id, v.recette, now);
    if (recette.length) await c.env.DB.batch(recette);
    await avertirStock(c, v.recette);
    return rediriger(c, '/produits', t('Produit ajouté.'));
});

app.put('/produits/:id{[0-9]+}', async (c) => {
    const t = c.var.t;
    const id = Number(c.req.param('id'));
    const produit = await c.env.DB.prepare('SELECT id FROM produits WHERE id = ?').bind(id).first();
    if (!produit) return c.notFound();
    const saisie = await lireFormulaire(c);
    const v = await validerProduit(c, saisie);
    if (!v.ok) return refuser(c, v.errors, saisie, `/produits/${id}/edit`);
    const d = v.data;
    const now = maintenant();
    const db = c.env.DB;
    await db.batch([
        db.prepare('UPDATE produits SET categorie_id = ?, nom = ?, prix = ?, actif = ?, updated_at = ? WHERE id = ?').bind(
            d.categorie_id,
            d.nom,
            d.prix,
            d.actif,
            now,
            id,
        ),
        // La nouvelle recette remplace l'ancienne
        db.prepare('DELETE FROM recettes WHERE produit_id = ?').bind(id),
        ...insererRecette(c, id, v.recette, now),
    ]);
    await avertirStock(c, v.recette);
    return rediriger(c, '/produits', t('Produit modifié.'));
});

app.delete('/produits/:id{[0-9]+}', async (c) => {
    const t = c.var.t;
    const id = Number(c.req.param('id'));
    const produit = await c.env.DB.prepare('SELECT id FROM produits WHERE id = ?').bind(id).first();
    if (!produit) return c.notFound();
    // les anciennes ventes gardent le nom et le prix
    const db = c.env.DB;
    await db.batch([db.prepare('DELETE FROM recettes WHERE produit_id = ?').bind(id), db.prepare('DELETE FROM produits WHERE id = ?').bind(id)]);
    return rediriger(c, '/produits', t('Produit supprimé.'));
});

export default app;
