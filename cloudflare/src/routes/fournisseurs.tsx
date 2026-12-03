/** @jsxImportSource hono/jsx */
// Fournisseurs (équivalent de FournisseurController et des vues fournisseurs/*).
import { Hono, type Context } from 'hono';
import type { Env } from '../types';
import { lireFormulaire, old, rediriger, refuser, retour, valider, type Saisie } from '../lib/formulaire';
import { maintenant, mru } from '../lib/format';
import { Erreur, Methode, js, page } from '../views/layout';

const app = new Hono<Env>();

type Fournisseur = { id: number; nom: string; telephone: string | null; note: string | null };

async function trouver(c: Context<Env>): Promise<Fournisseur | null> {
    return c.env.DB.prepare('SELECT id, nom, telephone, note FROM fournisseurs WHERE id = ?').bind(Number(c.req.param('id'))).first<Fournisseur>();
}

function validerFournisseur(c: Context<Env>, saisie: Saisie, fournisseur: Fournisseur | null = null) {
    return valider(c, saisie, {
        nom: `required|string|max:100|unique:fournisseurs,nom${fournisseur ? ',' + fournisseur.id : ''}`,
        telephone: 'nullable|string|max:30',
        note: 'nullable|string|max:255',
    });
}

/** Champs du formulaire (équivalent de fournisseurs/_champs.blade.php). */
function Champs({ c, fournisseur }: { c: Context<Env>; fournisseur: Partial<Fournisseur> }) {
    const t = c.var.t;
    return (
        <>
            <label for="nom">{t('Nom')}</label>
            <input id="nom" type="text" name="nom" value={old(c, 'nom', fournisseur.nom)} required />
            <Erreur c={c} champ="nom" />

            <label for="telephone">{t('Téléphone')}</label>
            <input id="telephone" type="text" name="telephone" value={old(c, 'telephone', fournisseur.telephone)} inputmode="tel" />
            <Erreur c={c} champ="telephone" />

            <label for="note">{t('Note (facultatif)')}</label>
            <input id="note" type="text" name="note" value={old(c, 'note', fournisseur.note)} placeholder={t('Exemple : livre le lundi')} />
            <Erreur c={c} champ="note" />
        </>
    );
}

app.get('/fournisseurs', async (c) => {
    const t = c.var.t;
    const locale = c.var.locale;
    const { results: fournisseurs } = await c.env.DB.prepare(
        `SELECT f.id, f.nom, f.telephone, f.note,
                (SELECT COUNT(*) FROM achats a WHERE a.fournisseur_id = f.id) AS achats_count,
                (SELECT SUM(a.total) FROM achats a WHERE a.fournisseur_id = f.id) AS total_achats,
                (SELECT SUM(p.montant) FROM paiements_achat p JOIN achats a ON a.id = p.achat_id WHERE a.fournisseur_id = f.id) AS total_paye
         FROM fournisseurs f ORDER BY f.nom`,
    ).all<Fournisseur & { achats_count: number; total_achats: number | null; total_paye: number | null }>();

    return page(
        c,
        t('Fournisseurs'),
        <>
            <div class="entete">
                <div>
                    <h1>{t('Fournisseurs')}</h1>
                    <p>{t("Moulin, grossiste, livreur de gaz… et ce qu'on leur doit.")}</p>
                </div>
                <a href="/achats" class="btn btn-2">
                    {t('Voir les achats')}
                </a>
            </div>

            <div class="grille" style="grid-template-columns: minmax(0, 2fr) minmax(0, 1fr); align-items: start;">
                <div class="card">
                    {fournisseurs.length === 0 ? (
                        <p class="muted">{t("Aucun fournisseur pour l'instant.")}</p>
                    ) : (
                        <table>
                            <thead>
                                <tr>
                                    <th>{t('Nom')}</th>
                                    <th>{t('Téléphone')}</th>
                                    <th class="right">{t('Achats')}</th>
                                    <th class="right">{t('Reste à payer')}</th>
                                    <th></th>
                                </tr>
                            </thead>
                            <tbody>
                                {fournisseurs.map((f) => {
                                    const reste = Math.trunc(f.total_achats ?? 0) - Math.trunc(f.total_paye ?? 0);
                                    return (
                                        <tr>
                                            <td>
                                                <a href={`/achats?fournisseur=${f.id}`}>
                                                    <strong>{f.nom}</strong>
                                                </a>
                                                {f.note && (
                                                    <div class="muted" style="font-size: .85rem;">
                                                        {f.note}
                                                    </div>
                                                )}
                                            </td>
                                            <td class="nowrap">{f.telephone ?? '—'}</td>
                                            <td class="right nowrap">
                                                {f.achats_count} · {mru(f.total_achats ?? 0, locale)}
                                            </td>
                                            <td class="right nowrap">
                                                {reste > 0 ? <span class="badge alerte">{mru(reste, locale)}</span> : <span class="muted">{mru(0, locale)}</span>}
                                            </td>
                                            <td class="right">
                                                <a href={`/fournisseurs/${f.id}/edit`} class="btn btn-2 btn-sm">
                                                    {t('Modifier')}
                                                </a>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    )}
                </div>

                <div class="card">
                    <h2>{t('Nouveau fournisseur')}</h2>
                    <form method="post" action="/fournisseurs">
                        <Champs c={c} fournisseur={{}} />
                        <button class="btn mt">{t('Ajouter')}</button>
                    </form>
                </div>
            </div>
        </>,
    );
});

app.post('/fournisseurs', async (c) => {
    const t = c.var.t;
    const saisie = await lireFormulaire(c);
    const v = await validerFournisseur(c, saisie);
    if (!v.ok) return refuser(c, v.errors, saisie, '/fournisseurs');

    const now = maintenant();
    await c.env.DB.prepare('INSERT INTO fournisseurs (nom, telephone, note, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
        .bind(String(v.data.nom), v.data.telephone ?? null, v.data.note ?? null, now, now)
        .run();

    return retour(c, { succes: t('Fournisseur ajouté.') }, '/fournisseurs');
});

app.get('/fournisseurs/:id{[0-9]+}/edit', async (c) => {
    const t = c.var.t;
    const fournisseur = await trouver(c);
    if (!fournisseur) return c.notFound();

    return page(
        c,
        t('Modifier un fournisseur'),
        <>
            <div class="entete">
                <div>
                    <h1>{t('Modifier « :nom »', { nom: fournisseur.nom })}</h1>
                    <p>
                        <a href="/fournisseurs">{t('← Retour aux fournisseurs')}</a>
                    </p>
                </div>
            </div>

            <div class="card" style="max-width: 520px;">
                <form method="post" action={`/fournisseurs/${fournisseur.id}`}>
                    <Methode m="PUT" />
                    <Champs c={c} fournisseur={fournisseur} />
                    <div class="inline mt">
                        <button class="btn">{t('Enregistrer')}</button>
                        <a href="/fournisseurs" class="btn btn-2">
                            {t('Annuler')}
                        </a>
                    </div>
                </form>

                <form
                    method="post"
                    action={`/fournisseurs/${fournisseur.id}`}
                    class="mt"
                    onsubmit={`return confirm(${js(t('Supprimer le fournisseur « :nom » ?', { nom: fournisseur.nom }))})`}
                >
                    <Methode m="DELETE" />
                    <button class="btn btn-danger btn-sm">{t('Supprimer ce fournisseur')}</button>
                </form>
            </div>
        </>,
    );
});

const modifier = async (c: Context<Env>) => {
    const t = c.var.t;
    const fournisseur = await trouver(c);
    if (!fournisseur) return c.notFound();
    const saisie = await lireFormulaire(c);
    const v = await validerFournisseur(c, saisie, fournisseur);
    if (!v.ok) return refuser(c, v.errors, saisie, `/fournisseurs/${fournisseur.id}/edit`);

    await c.env.DB.prepare('UPDATE fournisseurs SET nom = ?, telephone = ?, note = ?, updated_at = ? WHERE id = ?')
        .bind(String(v.data.nom), v.data.telephone ?? null, v.data.note ?? null, maintenant(), fournisseur.id)
        .run();

    return rediriger(c, '/fournisseurs', t('Fournisseur modifié.'));
};
app.put('/fournisseurs/:id{[0-9]+}', modifier);
app.patch('/fournisseurs/:id{[0-9]+}', modifier);

app.delete('/fournisseurs/:id{[0-9]+}', async (c) => {
    const t = c.var.t;
    const db = c.env.DB;
    const fournisseur = await trouver(c);
    if (!fournisseur) return c.notFound();

    // Supprimé seulement s'il n'a aucun achat (vérifié dans la même requête)
    const suppression = await db
        .prepare('DELETE FROM fournisseurs WHERE id = ? AND NOT EXISTS (SELECT 1 FROM achats WHERE fournisseur_id = ?)')
        .bind(fournisseur.id, fournisseur.id)
        .run();
    if (!suppression.meta.changes) {
        return retour(c, { erreur: t('Impossible de supprimer :nom : il a des achats enregistrés.', { nom: fournisseur.nom }) }, `/fournisseurs/${fournisseur.id}/edit`);
    }

    return rediriger(c, '/fournisseurs', t('Fournisseur supprimé.'));
});

export default app;
