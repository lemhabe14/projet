/** @jsxImportSource hono/jsx */
// Commandes clients (équivalent de CommandeController).
// L'acompte et le solde sont encaissés comme des ventes : ils comptent dans la caisse du jour.
import { Hono, type Context } from 'hono';
import type { Env } from '../types';
import { aujourdhui, maintenant, mru } from '../lib/format';
import { lireFormulaire, refuser, retour, valider, type Saisie } from '../lib/formulaire';
import { MODES_PAIEMENT, estEnCours } from '../lib/modeles';
import { reste, type Commande } from '../views/commandes/partiels';
import { VUES, pageIndex } from '../views/commandes/index';
import { pageFormulaire } from '../views/commandes/form';
import { pageDetail, type Paiement } from '../views/commandes/show';

const app = new Hono<Env>();

const SQL_PAYE = '(SELECT COALESCE(SUM(v.total), 0) FROM ventes v WHERE v.commande_id = commandes.id)';
const EN_COURS = "statut IN ('a_preparer', 'prete')";

async function trouver(c: Context<Env>, id: string): Promise<Commande | null> {
    return c.env.DB.prepare(`SELECT commandes.*, ${SQL_PAYE} AS paye FROM commandes WHERE id = ?`).bind(Number(id)).first<Commande>();
}

/** Redirection vers la commande avec un message d'erreur (->with('erreur', …)). */
function versCommande(c: Context<Env>, id: number, erreur: string) {
    c.var.session.flash('erreur', erreur);
    return c.redirect(`/commandes/${id}`);
}

/** Validation commune à l'ajout et à la modification (CommandeController::valider). */
async function validerCommande(c: Context<Env>, saisie: Saisie, nouvelle: boolean) {
    const v = await valider(c, saisie, {
        client: 'required|string|max:100',
        telephone: 'nullable|string|max:30',
        date_retrait: ['required', 'date_format:Y-m-d', ...(nouvelle ? ['after_or_equal:today'] : [])],
        heure_retrait: 'nullable|date_format:H:i',
        description: 'required|string|max:2000',
        prix: 'required|integer|min:1|max:100000000',
        ...(nouvelle
            ? {
                  acompte: 'nullable|integer|min:0',
                  mode_paiement: 'nullable|in:' + Object.keys(MODES_PAIEMENT).join(','),
              }
            : {}),
    });
    // Message personnalisé : 'date_retrait.after_or_equal'
    if (!v.ok && v.errors.date_retrait && nouvelle) {
        const d = String(saisie.date_retrait ?? '');
        if (/^\d{4}-\d{2}-\d{2}$/.test(d) && d < aujourdhui()) v.errors.date_retrait = c.var.t('La date de retrait ne peut pas être passée.');
    }
    return v;
}

// ---------- Liste ----------

app.get('/commandes', async (c) => {
    const db = c.env.DB;
    const demandee = c.req.query('vue') ?? '';
    const vue = Object.hasOwn(VUES, demandee) ? demandee : 'en_cours';

    const requete =
        vue === 'en_cours'
            ? db.prepare(`SELECT commandes.*, ${SQL_PAYE} AS paye FROM commandes WHERE ${EN_COURS} ORDER BY date_retrait, heure_retrait`)
            : db.prepare(`SELECT commandes.*, ${SQL_PAYE} AS paye FROM commandes WHERE statut = ? ORDER BY date_retrait DESC LIMIT 200`).bind(vue);
    const [liste, nb] = await db.batch<any>([requete, db.prepare(`SELECT COUNT(*) AS n FROM commandes WHERE ${EN_COURS}`)]);

    return pageIndex(c, liste.results as Commande[], vue, (nb.results[0] as { n: number }).n);
});

// ---------- Nouvelle commande ----------

app.get('/commandes/create', (c) => pageFormulaire(c, null));

app.post('/commandes', async (c) => {
    const t = c.var.t;
    const db = c.env.DB;
    const saisie = await lireFormulaire(c);
    const v = await validerCommande(c, saisie, true);
    if (!v.ok) return refuser(c, v.errors, saisie, '/commandes/create');

    const data = v.data;
    const prix = Number(data.prix);
    const acompte = data.acompte === null || data.acompte === undefined ? 0 : Number(data.acompte);
    const mode = data.mode_paiement ?? null;

    if (acompte > prix) {
        return refuser(c, { acompte: t("L'acompte ne peut pas dépasser le prix (:prix).", { prix: mru(prix, c.var.locale) }) }, saisie, '/commandes/create');
    }
    if (acompte > 0 && !mode) {
        return refuser(c, { mode_paiement: t("Choisissez comment l'acompte est payé.") }, saisie, '/commandes/create');
    }

    const userId = c.var.user!.id;
    const now = maintenant();
    const creer = db
        .prepare(
            `INSERT INTO commandes (user_id, client, telephone, date_retrait, heure_retrait, description, prix, statut, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, 'a_preparer', ?, ?) RETURNING id`,
        )
        .bind(userId, data.client, data.telephone ?? null, data.date_retrait, data.heure_retrait ?? null, data.description, prix, now, now);

    let id: number;
    if (acompte > 0) {
        // Une seule transaction : la commande, puis l'acompte enregistré comme une vente d'une ligne
        // (même enregistrement que Commande::encaisser / encaisserCommande).
        const [cmd] = await db.batch<{ id: number }>([
            creer,
            db
                .prepare(
                    `INSERT INTO ventes (user_id, commande_id, total, mode_paiement, montant_recu, created_at, updated_at)
                     VALUES (?, last_insert_rowid(), ?, ?, ?, ?, ?)`,
                )
                .bind(userId, acompte, mode, mode === 'especes' ? acompte : null, now, now),
            db
                .prepare(
                    `INSERT INTO vente_lignes (vente_id, produit_id, nom, prix_unitaire, quantite, total, created_at, updated_at)
                     SELECT id, NULL, 'Acompte commande n° ' || commande_id || ' – ' || ?, total, 1, total, ?, ? FROM ventes WHERE id = last_insert_rowid()`,
                )
                .bind(data.client, now, now),
        ]);
        id = cmd.results[0].id;
    } else {
        id = (await creer.first<{ id: number }>())!.id;
    }

    c.var.session.flash(
        'succes',
        t('Commande n° :id enregistrée.', { id }) + (acompte > 0 ? ' ' + t('Acompte de :montant encaissé.', { montant: mru(acompte, c.var.locale) }) : ''),
    );
    return c.redirect(`/commandes/${id}`);
});

// ---------- Détail ----------

app.get('/commandes/:id{[0-9]+}', async (c) => {
    const db = c.env.DB;
    const commande = await trouver(c, c.req.param('id'));
    if (!commande) return c.notFound();

    const [ventes, auteur] = await db.batch<any>([
        db.prepare('SELECT id, total, mode_paiement, created_at FROM ventes WHERE commande_id = ? ORDER BY id').bind(commande.id),
        db.prepare('SELECT name FROM users WHERE id = ?').bind(commande.user_id),
    ]);
    const nom = (auteur.results[0] as { name: string } | undefined)?.name ?? null;
    return pageDetail(c, commande, nom, ventes.results as Paiement[]);
});

// ---------- Modification ----------

app.get('/commandes/:id{[0-9]+}/edit', async (c) => {
    const commande = await trouver(c, c.req.param('id'));
    if (!commande) return c.notFound();
    if (!estEnCours(commande.statut)) {
        return versCommande(c, commande.id, c.var.t('Une commande retirée ou annulée ne peut plus être modifiée.'));
    }
    return pageFormulaire(c, commande);
});

app.put('/commandes/:id{[0-9]+}', async (c) => {
    const t = c.var.t;
    const commande = await trouver(c, c.req.param('id'));
    if (!commande) return c.notFound();
    if (!estEnCours(commande.statut)) {
        return versCommande(c, commande.id, t('Une commande retirée ou annulée ne peut plus être modifiée.'));
    }

    const saisie = await lireFormulaire(c);
    const v = await validerCommande(c, saisie, false);
    if (!v.ok) return refuser(c, v.errors, saisie, `/commandes/${commande.id}/edit`);
    if (Number(v.data.prix) < commande.paye) {
        return refuser(c, { prix: t('Le prix ne peut pas être plus bas que ce qui est déjà payé (:paye).', { paye: mru(commande.paye, c.var.locale) }) }, saisie, `/commandes/${commande.id}/edit`);
    }

    // Comme $commande->update($data) : seuls les champs envoyés sont modifiés
    const champs = ['client', 'telephone', 'date_retrait', 'heure_retrait', 'description', 'prix'].filter((k) => k in v.data);
    const valeurs = champs.map((k) => (k === 'prix' ? Number(v.data.prix) : v.data[k]));
    await c.env.DB.prepare(`UPDATE commandes SET ${champs.map((k) => `${k} = ?`).join(', ')}, updated_at = ? WHERE id = ?`)
        .bind(...valeurs, maintenant(), commande.id)
        .run();

    c.var.session.flash('succes', t('Commande modifiée.'));
    return c.redirect(`/commandes/${commande.id}`);
});

// ---------- Prête, retrait, annulation ----------

app.post('/commandes/:id{[0-9]+}/prete', async (c) => {
    const t = c.var.t;
    const commande = await trouver(c, c.req.param('id'));
    if (!commande) return c.notFound();
    const repli = `/commandes/${commande.id}`;

    const maj = await c.env.DB.prepare("UPDATE commandes SET statut = 'prete', updated_at = ? WHERE id = ? AND statut = 'a_preparer'")
        .bind(maintenant(), commande.id)
        .run();
    if (maj.meta.changes === 0) return retour(c, { erreur: t("Cette commande n'est pas « à préparer ».") }, repli);

    return retour(
        c,
        {
            succes:
                t('Commande n° :id prête.', { id: commande.id }) +
                (commande.telephone ? ' ' + t('Vous pouvez appeler le client au :telephone.', { telephone: commande.telephone }) : ''),
        },
        repli,
    );
});

/** Le client vient chercher sa commande : on encaisse le reste. */
app.post('/commandes/:id{[0-9]+}/retrait', async (c) => {
    const t = c.var.t;
    const db = c.env.DB;
    const commande = await trouver(c, c.req.param('id'));
    if (!commande) return c.notFound();
    const repli = `/commandes/${commande.id}`;
    const dejaFinie = t('Cette commande est déjà retirée ou annulée.');
    if (!estEnCours(commande.statut)) return retour(c, { erreur: dejaFinie }, repli);

    const resteAPayer = reste(commande);
    const saisie = await lireFormulaire(c);
    const v = await valider(c, saisie, {
        mode_paiement: [resteAPayer > 0 ? 'required' : 'nullable', 'in:' + Object.keys(MODES_PAIEMENT).join(',')],
    });
    if (!v.ok) return refuser(c, v.errors, saisie, repli);

    // Une seule transaction, et seulement si la commande est toujours en cours :
    // le solde (vente d'une ligne, comme Commande::encaisser) puis le changement d'état.
    const now = maintenant();
    const userId = c.var.user!.id;
    const mode = v.data.mode_paiement ?? null;
    const etapes = [];
    if (resteAPayer > 0) {
        etapes.push(
            db
                .prepare(
                    `INSERT INTO ventes (user_id, commande_id, total, mode_paiement, montant_recu, created_at, updated_at)
                     SELECT ?, id, ?, ?, ?, ?, ? FROM commandes WHERE id = ? AND ${EN_COURS}`,
                )
                .bind(userId, resteAPayer, mode, mode === 'especes' ? resteAPayer : null, now, now, commande.id),
            db
                .prepare(
                    `INSERT INTO vente_lignes (vente_id, produit_id, nom, prix_unitaire, quantite, total, created_at, updated_at)
                     SELECT id, NULL, ?, total, 1, total, ?, ? FROM ventes WHERE changes() > 0 AND id = last_insert_rowid() AND commande_id = ?`,
                )
                .bind(`Solde commande n° ${commande.id} – ${commande.client}`, now, now, commande.id),
        );
    }
    etapes.push(db.prepare(`UPDATE commandes SET statut = 'retiree', updated_at = ? WHERE id = ? AND ${EN_COURS}`).bind(now, commande.id));
    const resultats = await db.batch(etapes);
    if (resultats[resultats.length - 1].meta.changes === 0) return retour(c, { erreur: dejaFinie }, repli);

    return retour(
        c,
        {
            succes:
                t('Commande n° :id retirée par :client.', { id: commande.id, client: commande.client }) +
                (resteAPayer > 0 ? ' ' + t('Solde de :montant encaissé.', { montant: mru(resteAPayer, c.var.locale) }) : ''),
        },
        repli,
    );
});

app.post('/commandes/:id{[0-9]+}/annuler', async (c) => {
    const t = c.var.t;
    const commande = await trouver(c, c.req.param('id'));
    if (!commande) return c.notFound();
    const repli = `/commandes/${commande.id}`;

    const maj = await c.env.DB.prepare(`UPDATE commandes SET statut = 'annulee', updated_at = ? WHERE id = ? AND ${EN_COURS}`)
        .bind(maintenant(), commande.id)
        .run();
    if (maj.meta.changes === 0) return retour(c, { erreur: t('Cette commande est déjà retirée ou annulée.') }, repli);

    const paye = commande.paye;
    return retour(
        c,
        {
            succes:
                t('Commande n° :id annulée.', { id: commande.id }) +
                (paye > 0
                    ? ' ' +
                      t("L'acompte de :montant reste encaissé. Si vous le rendez au client, annulez la vente correspondante (voir « Paiements »).", {
                          montant: mru(paye, c.var.locale),
                      })
                    : ''),
        },
        repli,
    );
});

export default app;
