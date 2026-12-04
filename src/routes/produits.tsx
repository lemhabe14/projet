/** @jsxImportSource hono/jsx */
// Produits.
import { Hono } from 'hono';
import type { Context } from 'hono';
import { raw } from 'hono/html';
import type { Env } from '../types';
import { lireFormulaire, old, rediriger, refuser, valider, type Saisie } from '../lib/formulaire';
import { mru, maintenant } from '../lib/format';
import { Erreur, Methode, js, page } from '../views/layout';

const app = new Hono<Env>();

type Produit = { id: number; categorie_id: number | null; nom: string; prix: number; actif: number; categorie_nom?: string | null };
type Categorie = { id: number; nom: string };

/** Échappe un texte pour l'insérer dans du HTML brut (équivalent de e()). */
const e = (s: string) =>
    s.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' })[ch]!);

/** Comme $request->boolean() : « 1 », « true », « on », « yes » valent vrai. */
const booleen = (v: unknown) => ['1', 'true', 'on', 'yes'].includes(String(v ?? '').toLowerCase());

async function categories(c: Context<Env>) {
    const { results } = await c.env.DB.prepare('SELECT id, nom FROM categories ORDER BY nom').all<Categorie>();
    return results;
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
        'SELECT p.*, c.nom AS categorie_nom FROM produits p LEFT JOIN categories c ON c.id = p.categorie_id' +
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
                <div class="inline">
                    <a href="/categories" class="btn btn-2">
                        {t('Catégories')}
                    </a>
                    <a href="/produits/create" class="btn">
                        + {t('Nouveau produit')}
                    </a>
                </div>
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
function formulaire(c: Context<Env>, produit: Produit | null, cats: Categorie[]) {
    const t = c.var.t;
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
    );
}

app.get('/produits/create', async (c) => formulaire(c, null, await categories(c)));

app.get('/produits/:id{[0-9]+}/edit', async (c) => {
    const produit = await c.env.DB.prepare('SELECT * FROM produits WHERE id = ?').bind(Number(c.req.param('id'))).first<Produit>();
    if (!produit) return c.notFound();
    return formulaire(c, produit, await categories(c));
});

/** Règles communes à l'ajout et à la modification. */
async function validerProduit(c: Context<Env>, saisie: Saisie) {
    const v = await valider(c, saisie, {
        nom: 'required|string|max:100',
        categorie_id: 'nullable|exists:categories,id',
        prix: 'required|integer|min:0|max:10000000',
    });
    if (!v.ok) return v;
    return {
        ok: true as const,
        data: {
            nom: String(v.data.nom),
            categorie_id: v.data.categorie_id === null || v.data.categorie_id === undefined ? null : Number(v.data.categorie_id),
            prix: Number(v.data.prix),
            actif: booleen(saisie.actif) ? 1 : 0,
        },
    };
}

app.post('/produits', async (c) => {
    const t = c.var.t;
    const saisie = await lireFormulaire(c);
    const v = await validerProduit(c, saisie);
    if (!v.ok) return refuser(c, v.errors, saisie, '/produits/create');
    const d = v.data;
    const now = maintenant();
    await c.env.DB.prepare('INSERT INTO produits (categorie_id, nom, prix, actif, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(d.categorie_id, d.nom, d.prix, d.actif, now, now)
        .run();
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
    await c.env.DB.prepare('UPDATE produits SET categorie_id = ?, nom = ?, prix = ?, actif = ?, updated_at = ? WHERE id = ?')
        .bind(d.categorie_id, d.nom, d.prix, d.actif, maintenant(), id)
        .run();
    return rediriger(c, '/produits', t('Produit modifié.'));
});

app.delete('/produits/:id{[0-9]+}', async (c) => {
    const t = c.var.t;
    const id = Number(c.req.param('id'));
    const produit = await c.env.DB.prepare('SELECT id FROM produits WHERE id = ?').bind(id).first();
    if (!produit) return c.notFound();
    // les anciennes ventes gardent le nom et le prix
    await c.env.DB.prepare('DELETE FROM produits WHERE id = ?').bind(id).run();
    return rediriger(c, '/produits', t('Produit supprimé.'));
});

export default app;
