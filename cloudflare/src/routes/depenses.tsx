/** @jsxImportSource hono/jsx */
// Dépenses (équivalent de DepenseController et depenses/index.blade.php).
import { Hono } from 'hono';
import type { Env } from '../types';
import { lireFormulaire, old, rediriger, refuser, valider } from '../lib/formulaire';
import { aujourdhui, bornesMois, format, isoFormat, maintenant, moisCourant, mru } from '../lib/format';
import { CATEGORIES_DEPENSE, libelleCategorieDepense } from '../lib/modeles';
import { Methode, js, page } from '../views/layout';

const app = new Hono<Env>();

type Depense = {
    id: number;
    user_id: number | null;
    date: string;
    categorie: string;
    libelle: string | null;
    montant: number;
    user_name: string | null;
};

/** Mois « AAAA-MM » décalé de n mois. */
function decaler(mois: string, n: number): string {
    const [a, m] = mois.split('-').map(Number);
    return new Date(Date.UTC(a, m - 1 + n, 1)).toISOString().slice(0, 7);
}

app.get('/depenses', async (c) => {
    const t = c.var.t;
    const locale = c.var.locale;
    const brut = (c.req.query('mois') ?? '').trim();
    const v = await valider(c, { mois: brut === '' ? null : brut }, { mois: 'nullable|date_format:Y-m' });
    if (!v.ok) return refuser(c, v.errors, c.req.query(), '/');

    const mois = brut !== '' ? brut : moisCourant();
    const { debut, fin } = bornesMois(mois);

    const { results: depenses } = await c.env.DB.prepare(
        `SELECT d.*, u.name AS user_name FROM depenses d LEFT JOIN users u ON u.id = d.user_id
         WHERE d.date BETWEEN ? AND ? ORDER BY d.date DESC, d.id DESC`,
    )
        .bind(debut, fin)
        .all<Depense>();

    // Total par catégorie, du plus gros au plus petit
    const groupes = new Map<string, number>();
    for (const d of depenses) groupes.set(d.categorie, (groupes.get(d.categorie) ?? 0) + d.montant);
    const parCategorie = [...groupes.entries()]
        .map(([code, total]) => ({ libelle: libelleCategorieDepense(code, t), total }))
        .sort((a, b) => b.total - a.total);
    const total = depenses.reduce((s, d) => s + d.montant, 0);
    const max = Math.max(1, ...parCategorie.map((x) => x.total));

    const premiereErreur = Object.values(c.var.errors)[0];
    const categorieChoisie = old(c, 'categorie', null);

    return page(
        c,
        t('Dépenses'),
        <>
            <div class="entete">
                <div>
                    <h1>{t('Dépenses de :mois', { mois: isoFormat(mois, 'MMMM YYYY', locale) })}</h1>
                    <p>
                        {t('Loyer, électricité, salaires, transport… Les achats de farine, sucre, etc. se saisissent dans')}{' '}
                        <a href="/achats">{t('Achats')}</a>.
                    </p>
                </div>
                <div class="inline">
                    <a href={`/depenses?mois=${decaler(mois, -1)}`} class="btn btn-2" aria-label={t('Mois précédent')}>
                        {t('←')}
                    </a>
                    <form method="get" class="inline">
                        <input type="month" name="mois" value={mois} max={moisCourant()} aria-label={t('Mois')} onchange="this.form.submit()" />
                    </form>
                    {mois < moisCourant() && (
                        <a href={`/depenses?mois=${decaler(mois, 1)}`} class="btn btn-2" aria-label={t('Mois suivant')}>
                            {t('→')}
                        </a>
                    )}
                </div>
            </div>

            {premiereErreur && <div class="flash erreur">{premiereErreur}</div>}

            <div class="grille" style="grid-template-columns: minmax(0, 2fr) minmax(0, 1fr); align-items: start;">
                <div>
                    <div class="grille g-2">
                        <div class="card tuile">
                            <div class="label">{t('Total du mois')}</div>
                            <div class="valeur">{mru(total, locale)}</div>
                            <div class="detail">{t(':nb dépense(s)', { nb: depenses.length })}</div>
                        </div>
                        <div class="card">
                            <h2 style="font-size: .95rem;">{t('Par catégorie')}</h2>
                            {parCategorie.length === 0 ? (
                                <p class="muted" style="margin: 0;">
                                    {t('Rien ce mois-ci.')}
                                </p>
                            ) : (
                                <ul class="hbarres">
                                    {parCategorie.map((x) => (
                                        <li title={`${x.libelle} : ${mru(x.total, locale)}`}>
                                            <span class="nom">{x.libelle}</span>
                                            <span class="piste">
                                                <span class="barre" style={`width: ${Math.round(((x.total * 100) / max) * 0.5 * 10) / 10}%`}></span>
                                                <span class="val">{mru(x.total, locale)}</span>
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    </div>

                    <div class="card mt">
                        {depenses.length === 0 ? (
                            <p class="muted">{t('Aucune dépense ce mois-ci.')}</p>
                        ) : (
                            <table>
                                <thead>
                                    <tr>
                                        <th>{t('Date')}</th>
                                        <th>{t('Catégorie')}</th>
                                        <th>{t('Détail')}</th>
                                        <th class="right">{t('Montant')}</th>
                                        <th>{t('Par')}</th>
                                        <th></th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {depenses.map((d) => {
                                        const libelleCategorie = libelleCategorieDepense(d.categorie, t);
                                        return (
                                            <tr>
                                                <td class="nowrap">{format(d.date, 'd/m/Y')}</td>
                                                <td>{libelleCategorie}</td>
                                                <td class="muted">{d.libelle ?? ''}</td>
                                                <td class="right nowrap">
                                                    <strong>{mru(d.montant, locale)}</strong>
                                                </td>
                                                <td class="muted">{d.user_name ?? '—'}</td>
                                                <td class="right">
                                                    <form
                                                        method="post"
                                                        action={`/depenses/${d.id}`}
                                                        onsubmit={`return confirm(${js(
                                                            t('Supprimer la dépense « :depense » de :montant ?', {
                                                                depense: libelleCategorie + (d.libelle ? ' – ' + d.libelle : ''),
                                                                montant: mru(d.montant, locale),
                                                            }),
                                                        )})`}
                                                    >
                                                        <Methode m="DELETE" />
                                                        <button class="btn btn-danger btn-sm" aria-label={t('Supprimer')}>
                                                            ✕
                                                        </button>
                                                    </form>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        )}
                    </div>
                </div>

                <div class="card">
                    <h2>{t('Nouvelle dépense')}</h2>
                    <form method="post" action="/depenses">
                        <label for="date">{t('Date')}</label>
                        <input id="date" type="date" name="date" value={old(c, 'date', aujourdhui())} max={aujourdhui()} required />

                        <label for="categorie">{t('Catégorie')}</label>
                        <select id="categorie" name="categorie" required>
                            {Object.entries(CATEGORIES_DEPENSE).map(([code, libelle]) => (
                                <option value={code} selected={categorieChoisie === code}>
                                    {t(libelle)}
                                </option>
                            ))}
                        </select>

                        <label for="libelle">{t('Détail (facultatif)')}</label>
                        <input
                            id="libelle"
                            type="text"
                            name="libelle"
                            value={old(c, 'libelle')}
                            maxlength={150}
                            placeholder={t('Exemple : salaire de Mohamed, facture SOMELEC')}
                        />

                        <label for="montant">{t('Montant (MRU)')}</label>
                        <input id="montant" type="number" name="montant" min="1" step="1" value={old(c, 'montant')} required />

                        <button class="btn mt">{t('Ajouter')}</button>
                    </form>
                </div>
            </div>
        </>,
    );
});

app.post('/depenses', async (c) => {
    const t = c.var.t;
    const locale = c.var.locale;
    const saisie = await lireFormulaire(c);
    const v = await valider(c, saisie, {
        date: 'required|date_format:Y-m-d|before_or_equal:today',
        categorie: 'required|in:' + Object.keys(CATEGORIES_DEPENSE).join(','),
        libelle: 'nullable|required_if:categorie,autre|string|max:150',
        montant: 'required|integer|min:1|max:100000000',
    });
    if (!v.ok) {
        const errors = { ...v.errors };
        // Message personnalisé de « libelle.required_if »
        const libelleVide = saisie.libelle === null || saisie.libelle === undefined || String(saisie.libelle).trim() === '';
        if (errors.libelle && libelleVide && String(saisie.categorie ?? '') === 'autre') {
            errors.libelle = t("Pour « Autre », précisez de quelle dépense il s'agit.");
        }
        return refuser(c, errors, saisie, '/depenses');
    }

    const d = {
        date: String(v.data.date),
        categorie: String(v.data.categorie),
        libelle: v.data.libelle === null || v.data.libelle === undefined ? null : String(v.data.libelle),
        montant: Number(v.data.montant),
    };
    const now = maintenant();
    await c.env.DB.prepare('INSERT INTO depenses (user_id, date, categorie, libelle, montant, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .bind(c.var.user?.id ?? null, d.date, d.categorie, d.libelle, d.montant, now, now)
        .run();

    return rediriger(
        c,
        `/depenses?mois=${d.date.slice(0, 7)}`,
        t('Dépense de :montant enregistrée (:categorie).', {
            montant: mru(d.montant, locale),
            categorie: libelleCategorieDepense(d.categorie, t),
        }),
    );
});

app.delete('/depenses/:id{[0-9]+}', async (c) => {
    const t = c.var.t;
    const id = Number(c.req.param('id'));
    const depense = await c.env.DB.prepare('SELECT id, date FROM depenses WHERE id = ?').bind(id).first<{ id: number; date: string }>();
    if (!depense) return c.notFound();
    await c.env.DB.prepare('DELETE FROM depenses WHERE id = ?').bind(id).run();
    return rediriger(c, `/depenses?mois=${depense.date.slice(0, 7)}`, t('Dépense supprimée.'));
});

export default app;
