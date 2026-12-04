/** @jsxImportSource hono/jsx */
// Catégories.
import { Hono } from 'hono';
import type { Env } from '../types';
import { lireFormulaire, old, refuser, retour, valider } from '../lib/formulaire';
import { maintenant } from '../lib/format';
import { Erreur, Methode, js, page } from '../views/layout';

const app = new Hono<Env>();

type Categorie = { id: number; nom: string; produits_count: number };

app.get('/categories', async (c) => {
    const t = c.var.t;
    const { results: categories } = await c.env.DB.prepare(
        'SELECT c.id, c.nom, (SELECT COUNT(*) FROM produits p WHERE p.categorie_id = c.id) AS produits_count FROM categories c ORDER BY c.nom',
    ).all<Categorie>();

    return page(
        c,
        t('Catégories'),
        <>
            <div class="entete">
                <div>
                    <h1>{t('Catégories')}</h1>
                    <p>{t('Pains, viennoiseries, gâteaux… pour ranger les produits.')}</p>
                    <p>
                        <a href="/produits">{t('← Retour aux produits')}</a>
                    </p>
                </div>
            </div>

            <div class="grille g-2" style="align-items: start;">
                <div class="card">
                    {categories.length === 0 ? (
                        <p class="muted">{t("Aucune catégorie pour l'instant.")}</p>
                    ) : (
                        <table>
                            <thead>
                                <tr>
                                    <th>{t('Nom')}</th>
                                    <th class="right">{t('Produits')}</th>
                                    <th></th>
                                </tr>
                            </thead>
                            <tbody>
                                {categories.map((categorie) => (
                                    <tr>
                                        <td>
                                            <form method="post" action={`/categories/${categorie.id}`} class="inline">
                                                <Methode m="PUT" />
                                                <input type="text" name="nom" value={categorie.nom} aria-label={t('Nom de la catégorie')} required />
                                                <button class="btn btn-2 btn-sm">{t('Renommer')}</button>
                                            </form>
                                        </td>
                                        <td class="right">{categorie.produits_count}</td>
                                        <td class="right">
                                            <form
                                                method="post"
                                                action={`/categories/${categorie.id}`}
                                                onsubmit={`return confirm(${js(
                                                    t('Supprimer la catégorie « :nom » ? Ses produits resteront, sans catégorie.', { nom: categorie.nom }),
                                                )})`}
                                            >
                                                <Methode m="DELETE" />
                                                <button class="btn btn-danger btn-sm">{t('Supprimer')}</button>
                                            </form>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </div>

                <div class="card">
                    <h2>{t('Nouvelle catégorie')}</h2>
                    <form method="post" action="/categories">
                        <label for="nom">{t('Nom')}</label>
                        <input id="nom" type="text" name="nom" value={old(c, 'nom')} required />
                        <Erreur c={c} champ="nom" />
                        <button class="btn mt">{t('Ajouter')}</button>
                    </form>
                </div>
            </div>
        </>,
    );
});

app.post('/categories', async (c) => {
    const t = c.var.t;
    const saisie = await lireFormulaire(c);
    const v = await valider(c, saisie, { nom: 'required|string|max:100|unique:categories,nom' });
    if (!v.ok) return refuser(c, v.errors, saisie, '/categories');
    const now = maintenant();
    await c.env.DB.prepare('INSERT INTO categories (nom, created_at, updated_at) VALUES (?, ?, ?)').bind(String(v.data.nom), now, now).run();
    return retour(c, { succes: t('Catégorie ajoutée.') }, '/categories');
});

app.put('/categories/:id{[0-9]+}', async (c) => {
    const t = c.var.t;
    const id = Number(c.req.param('id'));
    const categorie = await c.env.DB.prepare('SELECT id FROM categories WHERE id = ?').bind(id).first();
    if (!categorie) return c.notFound();
    const saisie = await lireFormulaire(c);
    const v = await valider(c, saisie, { nom: `required|string|max:100|unique:categories,nom,${id}` });
    if (!v.ok) return refuser(c, v.errors, saisie, '/categories');
    await c.env.DB.prepare('UPDATE categories SET nom = ?, updated_at = ? WHERE id = ?').bind(String(v.data.nom), maintenant(), id).run();
    return retour(c, { succes: t('Catégorie renommée.') }, '/categories');
});

app.delete('/categories/:id{[0-9]+}', async (c) => {
    const t = c.var.t;
    const db = c.env.DB;
    const id = Number(c.req.param('id'));
    const categorie = await db.prepare('SELECT id FROM categories WHERE id = ?').bind(id).first();
    if (!categorie) return c.notFound();
    // les produits restent, sans catégorie
    await db.batch([
        db.prepare('UPDATE produits SET categorie_id = NULL WHERE categorie_id = ?').bind(id),
        db.prepare('DELETE FROM categories WHERE id = ?').bind(id),
    ]);
    return retour(c, { succes: t('Catégorie supprimée.') }, '/categories');
});

export default app;
