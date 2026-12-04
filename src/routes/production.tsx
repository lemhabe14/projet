/** @jsxImportSource hono/jsx */
// Production du jour.
import { Hono } from 'hono';
import type { Context } from 'hono';
import type { Env } from '../types';
import { old, rediriger, refuser, valider, type Saisie } from '../lib/formulaire';
import { ajouterJours, arrondi3, aujourdhui, format, maintenant, mru, qte } from '../lib/format';
import { mouvementStock } from '../lib/modeles';
import { page } from '../views/layout';

const app = new Hono<Env>();

const CHAMPS = ['quantite_prevue', 'quantite_produite', 'invendus', 'pertes'] as const;
type Champ = (typeof CHAMPS)[number];

type Production = {
    id: number;
    date: string;
    produit_id: number | null;
    nom: string;
    prix_unitaire: number;
    quantite_prevue: number | null;
    quantite_produite: number;
    invendus: number | null;
    pertes: number | null;
};
type Produit = { id: number; nom: string; prix: number; actif: number; categorie_nom: string | null };

/**
 * Jour demandé (?date=AAAA-MM-JJ, au plus demain) ou aujourd'hui.
 * Si la date est refusée, renvoie la réponse de refus (retour avec l'erreur).
 */
async function jour(c: Context<Env>, repli: string): Promise<{ date: string } | { refus: Response }> {
    const brut = c.req.query('date');
    const date = brut === undefined || brut.trim() === '' ? null : brut.trim();
    const v = await valider(c, { date }, { date: `nullable|date_format:Y-m-d|before_or_equal:${aujourdhui(1)}` });
    if (!v.ok) return { refus: refuser(c, v.errors, c.req.query(), repli) };
    return { date: date ?? aujourdhui() };
}

app.get('/production', async (c) => {
    const t = c.var.t;
    const locale = c.var.locale;
    const db = c.env.DB;
    const j = await jour(c, '/');
    if ('refus' in j) return j.refus;
    const date = j.date;

    // keyBy('produit_id') : une seule saisie par produit (la dernière)
    const { results: saisiesDuJour } = await db.prepare('SELECT * FROM productions WHERE date = ? ORDER BY id').bind(date).all<Production>();
    const productions = new Map<string, Production>();
    for (const p of saisiesDuJour) productions.set(p.produit_id === null ? '' : String(p.produit_id), p);

    // Quantités vendues à la caisse ce jour-là, par produit
    const { results: ventes } = await db
        .prepare(
            `SELECT vl.produit_id AS pid, SUM(vl.quantite) AS qte
             FROM vente_lignes vl JOIN ventes v ON v.id = vl.vente_id
             WHERE v.created_at >= ? AND v.created_at <= ? AND vl.produit_id IS NOT NULL
             GROUP BY vl.produit_id`,
        )
        .bind(`${date} 00:00:00`, `${date} 23:59:59`)
        .all<{ pid: number; qte: number }>();
    const vendus = new Map(ventes.map((v) => [v.pid, Number(v.qte)]));

    // Produits actifs + produits déjà saisis ce jour-là (même s'ils sont devenus inactifs)
    const ids = saisiesDuJour.map((p) => p.produit_id).filter((id): id is number => !!id);
    const { results: produitsBruts } = await db
        .prepare(
            `SELECT p.id, p.nom, p.prix, p.actif, c.nom AS categorie_nom
             FROM produits p LEFT JOIN categories c ON c.id = p.categorie_id
             WHERE p.actif = 1${ids.length ? ` OR p.id IN (${ids.map(() => '?').join(', ')})` : ''}`,
        )
        .bind(...ids)
        .all<Produit>();
    const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
    const produits = [...produitsBruts].sort((a, b) => cmp(a.categorie_nom ?? 'zzz', b.categorie_nom ?? 'zzz') || cmp(a.nom, b.nom));

    const lignes = produits.map((produit) => {
        const p = productions.get(String(produit.id)) ?? null;
        const vendu = Math.trunc(vendus.get(produit.id) ?? 0);
        return {
            produit,
            production: p,
            vendus: vendu,
            ecart: p && p.invendus !== null ? p.quantite_produite - vendu - p.invendus - (p.pertes ?? 0) : null,
        };
    });

    const saisies = [...productions.values()];
    const totaux = {
        produite: saisies.reduce((s, p) => s + (p.quantite_produite ?? 0), 0),
        vendus: lignes.reduce((s, l) => s + l.vendus, 0),
        invendus: saisies.reduce((s, p) => s + (p.invendus ?? 0), 0),
        pertes: saisies.reduce((s, p) => s + (p.pertes ?? 0), 0),
        valeur_pertes: saisies.reduce((s, p) => s + (p.pertes ?? 0) * p.prix_unitaire, 0),
    };

    const demain = aujourdhui(1);
    const aDesErreurs = Object.keys(c.var.errors).length > 0;

    // Ligne de groupe à chaque changement de catégorie
    let categorie: string | null | false = false;
    const corps = lignes.map((ligne) => {
        const p = ligne.production;
        const id = ligne.produit.id;
        const nom = ligne.produit.nom;
        let groupe = null;
        if (categorie !== ligne.produit.categorie_nom) {
            categorie = ligne.produit.categorie_nom;
            groupe = (
                <tr class="groupe">
                    <td colspan={7}>{categorie ?? t('Sans catégorie')}</td>
                </tr>
            );
        }
        const champ = (nomChamp: Champ, libelle: string) => (
            <td class="right">
                <input
                    type="number"
                    min="0"
                    step="1"
                    inputmode="numeric"
                    class="qte-saisie"
                    name={`lignes[${id}][${nomChamp}]`}
                    value={String(old(c, `lignes.${id}.${nomChamp}`, p ? p[nomChamp] : null) ?? '')}
                    aria-label={`${libelle} : ${nom}`}
                />
            </td>
        );
        return (
            <>
                {groupe}
                <tr>
                    <td>
                        <strong>{nom}</strong>
                        {!ligne.produit.actif && (
                            <>
                                {' '}
                                <span class="badge">{t('Inactif')}</span>
                            </>
                        )}
                    </td>
                    {champ('quantite_prevue', t('Prévu'))}
                    {champ('quantite_produite', t('Produit'))}
                    <td class="right muted">{ligne.vendus}</td>
                    {champ('invendus', t('Invendus'))}
                    {champ('pertes', t('Pertes'))}
                    <td class="right">
                        {ligne.ecart === null ? (
                            <span class="muted">—</span>
                        ) : ligne.ecart === 0 ? (
                            <span class="badge ok">0</span>
                        ) : (
                            <span
                                class="badge alerte"
                                title={ligne.ecart > 0 ? t('Pièces manquantes : non vendues en caisse ?') : t('Plus de pièces comptées que produites')}
                            >
                                {(ligne.ecart > 0 ? '+' : '') + ligne.ecart}
                            </span>
                        )}
                    </td>
                </tr>
            </>
        );
    });

    return page(
        c,
        t('Production'),
        <>
            <div class="entete">
                <div>
                    <h1>{t('Production du :date', { date: format(date, 'd/m/Y') })}</h1>
                    <p>{t('Le matin : prévu et produit. Le soir : invendus et pertes.')}</p>
                </div>
                <div class="inline">
                    <a href={`/production?date=${ajouterJours(date, -1)}`} class="btn btn-2" aria-label={t('Jour précédent')}>
                        {t('←')}
                    </a>
                    <form method="get" class="inline">
                        <input type="date" name="date" value={date} max={demain} aria-label={t('Date')} onchange="this.form.submit()" />
                    </form>
                    {date < demain && (
                        <a href={`/production?date=${ajouterJours(date, 1)}`} class="btn btn-2" aria-label={t('Jour suivant')}>
                            {t('→')}
                        </a>
                    )}
                </div>
            </div>

            <div class="grille g-4">
                <div class="card tuile">
                    <div class="label">{t('Produit')}</div>
                    <div class="valeur">{totaux.produite}</div>
                    <div class="detail">{t('pièces fabriquées')}</div>
                </div>
                <div class="card tuile">
                    <div class="label">{t('Vendu (caisse)')}</div>
                    <div class="valeur">{totaux.vendus}</div>
                    <div class="detail">{t('pièces vendues ce jour')}</div>
                </div>
                <div class="card tuile">
                    <div class="label">{t('Invendus')}</div>
                    <div class="valeur">{totaux.invendus}</div>
                    <div class="detail">{t('restés en fin de journée')}</div>
                </div>
                <div class="card tuile">
                    <div class="label">{t('Pertes')}</div>
                    <div class="valeur">{mru(totaux.valeur_pertes, locale)}</div>
                    <div class="detail">{t(':nb pièce(s) jetée(s) ou abîmée(s)', { nb: totaux.pertes })}</div>
                </div>
            </div>

            {aDesErreurs && (
                <div class="flash erreur mt">{c.var.errors.stock ?? t('Vérifiez les quantités : elles doivent être des nombres entiers positifs.')}</div>
            )}

            <div class="card mt">
                {lignes.length === 0 ? (
                    <p class="muted">
                        {t('Aucun produit actif.')} <a href="/produits/create">{t("Ajoutez des produits d'abord.")}</a>
                    </p>
                ) : (
                    <form method="post" action={`/production?date=${date}`}>
                        <table class="saisie production">
                            <thead>
                                <tr>
                                    <th>{t('Produit')}</th>
                                    <th class="right">{t('Prévu')}</th>
                                    <th class="right">{t('Produit')}</th>
                                    <th class="right" title={t('Calculé automatiquement depuis la caisse')}>
                                        {t('Vendu')}
                                    </th>
                                    <th class="right" title={t('Restés en fin de journée')}>
                                        {t('Invendus')}
                                    </th>
                                    <th class="right" title={t('Jetés ou abîmés')}>
                                        {t('Pertes')}
                                    </th>
                                    <th class="right" title={t("Produit − vendu − invendus − pertes. Si ce n'est pas 0, une partie n'est pas expliquée.")}>
                                        {t('Écart')}
                                    </th>
                                </tr>
                            </thead>
                            <tbody>{corps}</tbody>
                        </table>
                        <div class="inline mt" style="justify-content: space-between; flex-wrap: wrap;">
                            <span class="muted" style="font-size: .9rem;">
                                {t("Laissez une ligne vide si le produit n'a pas été fabriqué. L'écart s'affiche une fois les invendus saisis.")}{' '}
                                {t('Les matières des recettes sont retirées du stock selon la quantité produite.')}
                            </span>
                            <button class="btn">{t('Enregistrer')}</button>
                        </div>
                    </form>
                )}
            </div>
        </>,
    );
});

/**
 * Lit « lignes[<id produit>][<champ>] » en gardant les identifiants des produits comme clés
 * (lireFormulaire transformerait ces clés numériques en liste 0, 1, 2…).
 */
async function lireLignes(c: Context<Env>): Promise<Saisie> {
    const type = c.req.header('content-type') ?? '';
    if (!type.includes('form')) return {};
    const fd = await c.req.formData();
    const saisie: Saisie = {};
    for (const [nom, brut] of fd.entries()) {
        if (typeof brut !== 'string') continue;
        const texte = brut.trim();
        const valeur = texte === '' ? null : texte;
        const m = /^lignes\[([^\]]*)\]\[([^\]]*)\]$/.exec(nom);
        if (m) {
            saisie.lignes ??= {};
            saisie.lignes[m[1]] ??= {};
            saisie.lignes[m[1]][m[2]] = valeur;
        } else if (!nom.includes('[')) {
            saisie[nom] = valeur;
        }
    }
    return saisie;
}

app.post('/production', async (c) => {
    const t = c.var.t;
    const db = c.env.DB;
    const j = await jour(c, '/production');
    if ('refus' in j) return j.refus;
    const date = j.date;

    const saisie = await lireLignes(c);
    const v = await valider(c, saisie, {
        lignes: 'array',
        'lignes.*.quantite_prevue': 'nullable|integer|min:0|max:100000',
        'lignes.*.quantite_produite': 'nullable|integer|min:0|max:100000',
        'lignes.*.invendus': 'nullable|integer|min:0|max:100000',
        'lignes.*.pertes': 'nullable|integer|min:0|max:100000',
    });
    if (!v.ok) return refuser(c, v.errors, saisie, `/production?date=${date}`);

    const lignes: Record<string, Record<string, string | null>> =
        saisie.lignes && typeof saisie.lignes === 'object' ? saisie.lignes : {};
    const ids = Object.keys(lignes).filter((k) => /^\d+$/.test(k)).map(Number);
    // Lignes traitées, pour retirer ensuite les matières des recettes (quantite 0 = ligne supprimée)
    const traitees: Ligne[] = [];
    let message = t('Production du :date enregistrée.', { date: format(date, 'd/m/Y') });

    if (ids.length) {
        const marques = ids.map(() => '?').join(', ');
        const [prods, existantes] = await db.batch([
            db.prepare(`SELECT id, nom, prix FROM produits WHERE id IN (${marques})`).bind(...ids),
            db.prepare(`SELECT * FROM productions WHERE date = ? AND produit_id IN (${marques})`).bind(date, ...ids),
        ]);
        const produits = new Map((prods.results as { id: number; nom: string; prix: number }[]).map((p) => [p.id, p]));
        const dejaSaisies = new Map((existantes.results as Production[]).map((p) => [p.produit_id, p]));

        const now = maintenant();
        const ecritures: D1PreparedStatement[] = [];
        for (const [cle, brutes] of Object.entries(lignes)) {
            const produit = produits.get(Number(cle));
            if (!produit) continue;

            const valeurs = Object.fromEntries(
                CHAMPS.map((champ) => {
                    const x = brutes?.[champ];
                    return [champ, x === null || x === undefined ? null : Number(x)];
                }),
            ) as Record<Champ, number | null>;
            const existante = dejaSaisies.get(produit.id);

            // Ligne vide : rien à garder
            if (CHAMPS.every((champ) => valeurs[champ] === null)) {
                if (existante) {
                    ecritures.push(db.prepare('DELETE FROM productions WHERE id = ?').bind(existante.id));
                    // les matières retirées pour cette ligne reviennent dans le stock
                    traitees.push({ produitId: produit.id, nom: produit.nom, quantite: 0, productionId: existante.id });
                }
                continue;
            }
            traitees.push({ produitId: produit.id, nom: produit.nom, quantite: valeurs.quantite_produite ?? 0, productionId: existante?.id ?? null });

            if (existante) {
                // le prix est figé à la première saisie de la journée
                ecritures.push(
                    db
                        .prepare(
                            `UPDATE productions SET nom = ?, quantite_prevue = ?, quantite_produite = ?, invendus = ?, pertes = ?, updated_at = ?
                             WHERE id = ?`,
                        )
                        .bind(
                            produit.nom,
                            valeurs.quantite_prevue,
                            valeurs.quantite_produite ?? 0,
                            valeurs.invendus,
                            valeurs.pertes,
                            now,
                            existante.id,
                        ),
                );
            } else {
                ecritures.push(
                    db
                        .prepare(
                            `INSERT INTO productions (date, produit_id, nom, prix_unitaire, quantite_prevue, quantite_produite, invendus, pertes, created_at, updated_at)
                             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                        )
                        .bind(
                            date,
                            produit.id,
                            produit.nom,
                            produit.prix,
                            valeurs.quantite_prevue,
                            valeurs.quantite_produite ?? 0,
                            valeurs.invendus,
                            valeurs.pertes,
                            now,
                            now,
                        ),
                );
            }
        }
        // Matières à retirer (ou à remettre) dans le stock, calculées avant d'enregistrer
        const plan = await prevoirMatieres(c, traitees);
        const manque = await stockInsuffisant(c, plan);
        if (manque) return refuser(c, { stock: manque }, saisie, `/production?date=${date}`);

        if (ecritures.length) await db.batch(ecritures);

        const utilise = await appliquerMatieres(c, date, traitees, plan);
        const matIds = [...utilise.keys()];
        if (matIds.length) {
            // Résumé du stock utilisé
            const { results: mats } = await db
                .prepare(`SELECT id, nom, unite FROM matieres WHERE id IN (${matIds.map(() => '?').join(', ')}) ORDER BY nom`)
                .bind(...matIds)
                .all<{ id: number; nom: string; unite: string }>();
            message +=
                ' ' +
                t('Stock : :liste.', {
                    liste: mats
                        .map((m) => {
                            const v = utilise.get(m.id)!;
                            return `${m.nom} ${v > 0 ? '+' : ''}${qte(v, c.var.locale)} ${m.unite}`;
                        })
                        .join(', '),
                });
        }
    }

    return rediriger(c, `/production?date=${date}`, message);
});

type Ligne = { produitId: number; nom: string; quantite: number; productionId: number | null };
/** Variation du stock d'une matière pour une ligne de production (index dans « traitees »). */
type Variation = { ligne: number; matiereId: number; variation: number };

/**
 * Calcule ce qu'il faut retirer du stock (variation négative) ou y remettre (positive)
 * pour que le total retiré pour chaque ligne vaille « quantité produite × recette ».
 * Si une ligne est modifiée (ou la recette), seule la différence compte.
 */
async function prevoirMatieres(c: Context<Env>, traitees: Ligne[]): Promise<Variation[]> {
    const db = c.env.DB;
    if (!traitees.length) return [];
    const produitIds = traitees.map((l) => l.produitId);
    const prodIds = traitees.map((l) => l.productionId).filter((id): id is number => id !== null);
    const [recettes, deja] = await db.batch([
        db.prepare(`SELECT produit_id, matiere_id, quantite FROM recettes WHERE produit_id IN (${produitIds.map(() => '?').join(', ')})`).bind(...produitIds),
        db
            .prepare(
                `SELECT production_id, matiere_id, SUM(quantite) AS total FROM mouvements_stock
                 WHERE type = 'production' AND production_id IN (${prodIds.length ? prodIds.map(() => '?').join(', ') : 'NULL'})
                 GROUP BY production_id, matiere_id`,
            )
            .bind(...prodIds),
    ]);
    const recetteRows = recettes.results as { produit_id: number; matiere_id: number; quantite: number }[];
    const dejaRows = deja.results as { production_id: number; matiere_id: number; total: number }[];

    const plan: Variation[] = [];
    traitees.forEach((l, i) => {
        const voulu = new Map(recetteRows.filter((r) => r.produit_id === l.produitId).map((r) => [r.matiere_id, -l.quantite * r.quantite]));
        const retire = new Map(dejaRows.filter((r) => r.production_id === l.productionId).map((r) => [r.matiere_id, Number(r.total)]));
        for (const matiereId of new Set([...voulu.keys(), ...retire.keys()])) {
            const variation = arrondi3((voulu.get(matiereId) ?? 0) - (retire.get(matiereId) ?? 0));
            if (Math.abs(variation) >= 0.0005) plan.push({ ligne: i, matiereId, variation });
        }
    });
    return plan;
}

/** Message « stock insuffisant » si une matière manque pour cette production, sinon null. */
async function stockInsuffisant(c: Context<Env>, plan: Variation[]): Promise<string | null> {
    const t = c.var.t;
    const total = new Map<number, number>();
    for (const p of plan) total.set(p.matiereId, (total.get(p.matiereId) ?? 0) + p.variation);
    const ids = [...total.keys()].filter((id) => total.get(id)! < 0);
    if (!ids.length) return null;
    const { results: mats } = await c.env.DB.prepare(
        `SELECT id, nom, unite, stock FROM matieres WHERE id IN (${ids.map(() => '?').join(', ')}) ORDER BY nom`,
    )
        .bind(...ids)
        .all<{ id: number; nom: string; unite: string; stock: number }>();
    const manque = mats.filter((m) => arrondi3(m.stock + total.get(m.id)!) < 0);
    if (!manque.length) return null;
    return t("Stock insuffisant pour cette production : :liste. Rien n'a été enregistré : ajoutez un achat ou une entrée dans Stock, ou baissez la quantité produite.", {
        liste: manque
            .map((m) =>
                t(':nom (il faut :besoin :unite, il reste :stock :unite)', {
                    nom: m.nom,
                    besoin: qte(-total.get(m.id)!, c.var.locale),
                    stock: qte(m.stock, c.var.locale),
                    unite: m.unite,
                }),
            )
            .join(', '),
    });
}

/** Enregistre les mouvements de stock prévus. Renvoie la variation totale, par matière. */
async function appliquerMatieres(c: Context<Env>, date: string, traitees: Ligne[], plan: Variation[]): Promise<Map<number, number>> {
    const db = c.env.DB;
    const utilise = new Map<number, number>();
    if (!plan.length) return utilise;

    // Identifiants des lignes qui viennent d'être créées
    if (traitees.some((l) => l.productionId === null)) {
        const produitIds = traitees.map((l) => l.produitId);
        const { results } = await db
            .prepare(`SELECT id, produit_id FROM productions WHERE date = ? AND produit_id IN (${produitIds.map(() => '?').join(', ')})`)
            .bind(date, ...produitIds)
            .all<{ id: number; produit_id: number }>();
        for (const l of traitees) l.productionId ??= results.find((p) => p.produit_id === l.produitId)?.id ?? null;
    }

    for (const p of plan) {
        const l = traitees[p.ligne];
        if (l.productionId === null) continue;
        // les notes du stock restent en français, comme celles des achats
        const note = `Production du ${format(date, 'd/m/Y')} : ${l.quantite} × ${l.nom}`;
        try {
            await mouvementStock(c, p.matiereId, 'production', p.variation, c.var.user!.id, note, l.productionId);
        } catch (e) {
            if (e instanceof Error && e.message === 'Matière introuvable') continue; // supprimée entre-temps
            throw e;
        }
        utilise.set(p.matiereId, arrondi3((utilise.get(p.matiereId) ?? 0) + p.variation));
    }
    for (const [id, v] of utilise) if (Math.abs(v) < 0.0005) utilise.delete(id);
    return utilise;
}

export default app;
