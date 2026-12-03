/** @jsxImportSource hono/jsx */
// Ventes : historique du jour, clôture de caisse, ticket et annulation (équivalent de VenteController et ventes/*.blade.php).
import { Hono } from 'hono';
import type { Env } from '../types';
import { rediriger, refuser, valider } from '../lib/formulaire';
import { aujourdhui, format, mru } from '../lib/format';
import { libelleMode, MODES_PAIEMENT } from '../lib/modeles';
import { js, Methode, page } from '../views/layout';

const app = new Hono<Env>();

type Vente = {
    id: number;
    user_id: number | null;
    commande_id: number | null;
    total: number;
    mode_paiement: string;
    montant_recu: number | null;
    created_at: string;
};

/**
 * Ventes d'une journée + clôture de caisse (totaux par mode de paiement).
 */
app.get('/ventes', async (c) => {
    const t = c.var.t;
    const locale = c.var.locale;
    const db = c.env.DB;

    const saisie = { date: c.req.query('date')?.trim() || null };
    const v = await valider(c, saisie, { date: 'nullable|date_format:Y-m-d' });
    if (!v.ok) return refuser(c, v.errors, saisie);

    const jour = saisie.date ?? aujourdhui();

    const { results: ventes } = await db
        .prepare(
            `SELECT ventes.*, users.name AS user_name,
                (SELECT SUM(quantite) FROM vente_lignes WHERE vente_lignes.vente_id = ventes.id) AS lignes_sum_quantite
             FROM ventes LEFT JOIN users ON users.id = ventes.user_id
             WHERE ventes.created_at BETWEEN ? AND ?
             ORDER BY ventes.created_at DESC, ventes.id DESC`,
        )
        .bind(`${jour} 00:00:00`, `${jour} 23:59:59`)
        .all<Vente & { user_name: string | null; lignes_sum_quantite: number | null }>();

    const parMode = Object.keys(MODES_PAIEMENT).map((code) => {
        const lot = ventes.filter((x) => x.mode_paiement === code);
        return { code, libelle: libelleMode(code, t), nombre: lot.length, total: lot.reduce((s, x) => s + x.total, 0) };
    });
    const total = ventes.reduce((s, x) => s + x.total, 0);

    return page(
        c,
        t('Ventes'),
        <>
            <div class="entete">
                <div>
                    <h1>{t('Ventes du :date', { date: format(jour, 'd/m/Y') })}</h1>
                    <p>{t('Historique et clôture de caisse.')}</p>
                </div>
                <div class="inline no-print">
                    <form method="get" class="inline">
                        <input
                            type="date"
                            name="date"
                            value={jour}
                            max={aujourdhui()}
                            aria-label={t('Date')}
                            onchange="this.form.submit()"
                        />
                    </form>
                    <button type="button" class="btn btn-2" onclick="window.print()">
                        {t('Imprimer la clôture')}
                    </button>
                </div>
            </div>

            <div class="grille g-4">
                <div class="card tuile">
                    <div class="label">{t('Total encaissé')}</div>
                    <div class="valeur">{mru(total, locale)}</div>
                    <div class="detail">{t(':nombre vente(s)', { nombre: ventes.length })}</div>
                </div>
                {parMode
                    .filter((mode) => mode.code === 'especes' || mode.nombre !== 0)
                    .map((mode) => (
                        <div class="card tuile">
                            <div class="label">{mode.libelle}</div>
                            <div class="valeur">{mru(mode.total, locale)}</div>
                            <div class="detail">{t(':nombre vente(s)', { nombre: mode.nombre })}</div>
                        </div>
                    ))}
            </div>

            <div class="card mt">
                {ventes.length === 0 ? (
                    <p class="muted">{t('Aucune vente ce jour-là.')}</p>
                ) : (
                    <table>
                        <thead>
                            <tr>
                                <th>{t('N°')}</th>
                                <th>{t('Heure')}</th>
                                <th>{t('Articles')}</th>
                                <th>{t('Paiement')}</th>
                                <th>{t('Vendeur')}</th>
                                <th class="right">{t('Total')}</th>
                                <th class="no-print"></th>
                            </tr>
                        </thead>
                        <tbody>
                            {ventes.map((vente) => (
                                <tr>
                                    <td>{vente.id}</td>
                                    <td>{format(vente.created_at, 'H:i')}</td>
                                    <td>{Number(vente.lignes_sum_quantite ?? 0)}</td>
                                    <td>{libelleMode(vente.mode_paiement, t)}</td>
                                    <td class="muted">{vente.user_name ?? '—'}</td>
                                    <td class="right nowrap">
                                        <strong>{mru(vente.total, locale)}</strong>
                                    </td>
                                    <td class="right no-print">
                                        <a href={`/ventes/${vente.id}`} class="btn btn-2 btn-sm">
                                            {t('Ticket')}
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

app.get('/ventes/:id{[0-9]+}', async (c) => {
    const t = c.var.t;
    const locale = c.var.locale;
    const db = c.env.DB;
    const id = Number(c.req.param('id'));

    const [venteR, lignesR] = await db.batch<any>([
        db.prepare('SELECT * FROM ventes WHERE id = ?').bind(id),
        db.prepare('SELECT nom, quantite, total FROM vente_lignes WHERE vente_id = ? ORDER BY id').bind(id),
    ]);
    const vente = venteR.results[0] as Vente | undefined;
    if (!vente) return c.notFound();
    const lignes = lignesR.results as { nom: string; quantite: number; total: number }[];
    const monnaieRendue = vente.montant_recu === null ? null : vente.montant_recu - vente.total;

    return page(
        c,
        t('Ticket n° :id', { id: vente.id }),
        <>
            <div class="entete no-print">
                <div>
                    <h1>{t('Vente n° :id', { id: vente.id })}</h1>
                    <p>
                        <a href={`/ventes?date=${format(vente.created_at, 'Y-m-d')}`}>
                            {t('← Ventes du :date', { date: format(vente.created_at, 'd/m/Y') })}
                        </a>
                    </p>
                </div>
                <div class="inline">
                    <button type="button" class="btn btn-2" onclick="window.print()">
                        {t('Imprimer le ticket')}
                    </button>
                    <a href="/caisse" class="btn">
                        {t('Nouvelle vente')}
                    </a>
                </div>
            </div>

            <div class="card">
                <div class="ticket">
                    <div style="text-align: center;">
                        <strong>{t('Boulangerie ERP')}</strong>
                        <br />
                        {t('Ticket n° :id', { id: vente.id })}
                        <br />
                        {format(vente.created_at, 'd/m/Y H:i')}
                    </div>
                    <div class="sep"></div>
                    <table>
                        {lignes.map((ligne) => (
                            <tr>
                                <td>
                                    {ligne.quantite} × {ligne.nom}
                                </td>
                                <td class="right nowrap">{mru(ligne.total, locale)}</td>
                            </tr>
                        ))}
                    </table>
                    <div class="sep"></div>
                    <table>
                        <tr>
                            <td>
                                <strong>{t('TOTAL')}</strong>
                            </td>
                            <td class="right">
                                <strong>{mru(vente.total, locale)}</strong>
                            </td>
                        </tr>
                        <tr>
                            <td>{t('Paiement')}</td>
                            <td class="right">{libelleMode(vente.mode_paiement, t)}</td>
                        </tr>
                        {vente.montant_recu !== null && (
                            <>
                                <tr>
                                    <td>{t('Reçu')}</td>
                                    <td class="right">{mru(vente.montant_recu, locale)}</td>
                                </tr>
                                <tr>
                                    <td>{t('Rendu')}</td>
                                    <td class="right">{mru(monnaieRendue, locale)}</td>
                                </tr>
                            </>
                        )}
                    </table>
                    <div class="sep"></div>
                    <div style="text-align: center;">{t('Merci et à bientôt !')}</div>
                </div>
            </div>

            <form
                method="post"
                action={`/ventes/${vente.id}`}
                class="mt no-print"
                onsubmit={`return confirm(${js(
                    t('Annuler la vente n° :id (:total) ? Elle sera supprimée des ventes et du tableau de bord.', {
                        id: vente.id,
                        total: mru(vente.total, locale),
                    }),
                )})`}
            >
                <Methode m="DELETE" />
                <button class="btn btn-danger btn-sm">{t('Annuler cette vente')}</button>
            </form>
        </>,
    );
});

app.delete('/ventes/:id{[0-9]+}', async (c) => {
    const t = c.var.t;
    const db = c.env.DB;
    const id = Number(c.req.param('id'));

    const vente = await db.prepare('SELECT id, created_at FROM ventes WHERE id = ?').bind(id).first<{ id: number; created_at: string }>();
    if (!vente) return c.notFound();
    const date = format(vente.created_at, 'Y-m-d');

    await db.batch([
        db.prepare('DELETE FROM vente_lignes WHERE vente_id = ?').bind(id),
        db.prepare('DELETE FROM ventes WHERE id = ?').bind(id),
    ]);

    return rediriger(c, `/ventes?date=${date}`, t('Vente n° :id annulée.', { id: vente.id }));
});

export default app;
