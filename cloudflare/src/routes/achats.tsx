/** @jsxImportSource hono/jsx */
// Achats aux fournisseurs (équivalent de AchatController et des vues achats/*).
import { Hono, type Context } from 'hono';
import type { Env } from '../types';
import { lire, lireFormulaire, old, rediriger, refuser, retour, valider, type Saisie } from '../lib/formulaire';
import { arrondi3, aujourdhui, format, isoFormat, maintenant, mru, nombre, qte } from '../lib/format';
import { ErreurValidation, SQL_PAYE_ACHAT, resteDuTotal } from '../lib/modeles';
import { Methode, js, page } from '../views/layout';

const app = new Hono<Env>();

type Fournisseur = { id: number; nom: string; telephone: string | null; note: string | null };
type Achat = {
    id: number;
    fournisseur_id: number;
    user_id: number | null;
    date: string;
    total: number;
    note: string | null;
    paye: number;
};

const vide = (v: unknown) => v === null || v === undefined || (typeof v === 'string' && v.trim() === '');
const enNombre = (v: unknown): number | null => (vide(v) ? null : Number(String(v).replace(',', '.')));

/** Première erreur de validation (équivalent de $errors->first()). */
function PremiereErreur({ c }: { c: Context<Env> }) {
    const premiere = Object.values(c.var.errors)[0];
    return premiere ? <div class="flash erreur">{premiere}</div> : null;
}

async function trouverAchat(c: Context<Env>): Promise<Achat | null> {
    return c.env.DB.prepare(`SELECT achats.*, ${SQL_PAYE_ACHAT} AS paye FROM achats WHERE id = ?`).bind(Number(c.req.param('id'))).first<Achat>();
}

/** $request->boolean() */
const vrai = (v: string | undefined) => ['1', 'true', 'on', 'yes'].includes(String(v ?? '').toLowerCase());

/**
 * Instructions D1 d'un mouvement de stock (entrée ou sortie), à mettre dans un batch.
 * Si la matière a disparu ou si le stock deviendrait négatif, la mise à jour ne se fait pas,
 * stock_apres vaut NULL et l'insertion échoue : tout le batch est annulé (comme une transaction).
 */
function instructionsMouvement(
    db: D1Database,
    matiereId: number,
    type: 'entree' | 'sortie',
    quantite: number,
    userId: number,
    note: { sql: string; params: unknown[] },
    now: string,
): D1PreparedStatement[] {
    const variation = arrondi3(type === 'entree' ? quantite : -quantite);
    return [
        db
            .prepare('UPDATE matieres SET stock = round(stock + ?, 3), updated_at = ? WHERE id = ? AND round(stock + ?, 3) >= 0')
            .bind(variation, now, matiereId, variation),
        db
            .prepare(
                `INSERT INTO mouvements_stock (matiere_id, user_id, type, quantite, stock_apres, note, created_at, updated_at)
                 SELECT ?, ?, ?, ?, CASE WHEN changes() > 0 THEN (SELECT stock FROM matieres WHERE id = ?) END, ${note.sql}, ?, ?`,
            )
            .bind(matiereId, userId, type, variation, matiereId, ...note.params, now, now),
    ];
}

// ---------- Liste ----------

app.get('/achats', async (c) => {
    const t = c.var.t;
    const locale = c.var.locale;
    const db = c.env.DB;
    const idFournisseur = c.req.query('fournisseur');
    const fournisseur = idFournisseur
        ? await db.prepare('SELECT * FROM fournisseurs WHERE id = ?').bind(parseInt(idFournisseur, 10) || 0).first<Fournisseur>()
        : null;
    const nonPayes = vrai(c.req.query('non_payes'));

    const conditions: string[] = [];
    const params: unknown[] = [];
    if (fournisseur) {
        conditions.push('achats.fournisseur_id = ?');
        params.push(fournisseur.id);
    }
    if (nonPayes) conditions.push(`achats.total > ${SQL_PAYE_ACHAT}`);
    const { results: achats } = await db
        .prepare(
            `SELECT achats.*, ${SQL_PAYE_ACHAT} AS paye, f.nom AS fournisseur_nom
             FROM achats JOIN fournisseurs f ON f.id = achats.fournisseur_id
             ${conditions.length ? 'WHERE ' + conditions.join(' AND ') : ''}
             ORDER BY achats.date DESC, achats.id DESC LIMIT 200`,
        )
        .bind(...params)
        .all<Achat & { fournisseur_nom: string }>();

    const { results: fournisseurs } = await db.prepare('SELECT id, nom FROM fournisseurs ORDER BY nom').all<{ id: number; nom: string }>();
    const debutMois = aujourdhui().slice(0, 8) + '01';
    const mois = await db
        .prepare(`SELECT COALESCE(SUM(total), 0) AS s FROM achats WHERE date >= ?${fournisseur ? ' AND fournisseur_id = ?' : ''}`)
        .bind(...(fournisseur ? [debutMois, fournisseur.id] : [debutMois]))
        .first<{ s: number }>();
    const achatsMois = mois?.s ?? 0;
    const resteDu = await resteDuTotal(db, fournisseur?.id);
    const nomMois = isoFormat(new Date(), 'MMMM YYYY', locale);

    return page(
        c,
        t('Achats'),
        <>
            <div class="entete">
                <div>
                    <h1>{fournisseur ? t('Achats chez :nom', { nom: fournisseur.nom }) : t('Achats')}</h1>
                    <p>
                        {fournisseur ? (
                            <>
                                <a href="/achats">{t('← Tous les achats')}</a>
                                {fournisseur.telephone && <> · {t('Tél. :telephone', { telephone: fournisseur.telephone })}</>}
                            </>
                        ) : (
                            t('Achats de farine, gaz, emballages… et paiements aux fournisseurs.')
                        )}
                    </p>
                </div>
                <div class="inline">
                    <a href="/fournisseurs" class="btn btn-2">
                        {t('Fournisseurs')}
                    </a>
                    <a href={fournisseur ? `/achats/create?fournisseur=${fournisseur.id}` : '/achats/create'} class="btn">
                        + {t('Nouvel achat')}
                    </a>
                </div>
            </div>

            <div class="grille g-4">
                <div class="card tuile">
                    <div class="label">{t('Achats du mois')}</div>
                    <div class="valeur">{mru(achatsMois, locale)}</div>
                    <div class="detail">{nomMois.charAt(0).toUpperCase() + nomMois.slice(1)}</div>
                </div>
                <div class="card tuile">
                    <div class="label">{t('Reste à payer')}</div>
                    <div class="valeur">{mru(resteDu, locale)}</div>
                    <div class="detail">{fournisseur ? t('à :nom', { nom: fournisseur.nom }) : t('à tous les fournisseurs')}</div>
                </div>
            </div>

            <div class="card mt">
                <form method="get" class="inline" style="margin-bottom: 12px; flex-wrap: wrap;">
                    <select name="fournisseur" aria-label={t('Fournisseur')}>
                        <option value="">{t('Tous les fournisseurs')}</option>
                        {fournisseurs.map((f) => (
                            <option value={String(f.id)} selected={fournisseur?.id === f.id}>
                                {f.nom}
                            </option>
                        ))}
                    </select>
                    <label style="margin: 0; font-weight: normal;">
                        <input type="checkbox" name="non_payes" value="1" checked={nonPayes} /> {t('Pas encore payés')}
                    </label>
                    <button class="btn btn-2">{t('Filtrer')}</button>
                </form>

                {achats.length === 0 ? (
                    <p class="muted">{nonPayes ? t('Aucun achat à payer.') : t('Aucun achat.')}</p>
                ) : (
                    <table>
                        <thead>
                            <tr>
                                <th>{t('Date')}</th>
                                <th>{t('N°')}</th>
                                <th>{t('Fournisseur')}</th>
                                <th class="right">{t('Total')}</th>
                                <th class="right">{t('Payé')}</th>
                                <th class="right">{t('Reste')}</th>
                                <th></th>
                            </tr>
                        </thead>
                        <tbody>
                            {achats.map((achat) => {
                                const reste = achat.total - achat.paye;
                                return (
                                    <tr>
                                        <td class="nowrap">{format(achat.date, 'd/m/Y')}</td>
                                        <td>{achat.id}</td>
                                        <td>{achat.fournisseur_nom}</td>
                                        <td class="right nowrap">{mru(achat.total, locale)}</td>
                                        <td class="right nowrap muted">{mru(achat.paye, locale)}</td>
                                        <td class="right nowrap">
                                            {reste > 0 ? (
                                                <span class="badge alerte">{mru(reste, locale)}</span>
                                            ) : (
                                                <span class="badge ok">✓ {t('Payé')}</span>
                                            )}
                                        </td>
                                        <td class="right">
                                            <a href={`/achats/${achat.id}`} class="btn btn-2 btn-sm">
                                                {t('Voir')}
                                            </a>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                )}
            </div>
        </>,
    );
});

// ---------- Nouvel achat ----------

app.get('/achats/create', async (c) => {
    const t = c.var.t;
    const locale = c.var.locale;
    const db = c.env.DB;
    const [{ results: fournisseurs }, { results: matieres }] = await db.batch([
        db.prepare('SELECT id, nom FROM fournisseurs ORDER BY nom'),
        db.prepare('SELECT id, nom, unite FROM matieres ORDER BY nom'),
    ]) as [D1Result<{ id: number; nom: string }>, D1Result<{ id: number; nom: string; unite: string }>];
    const fournisseurChoisi = parseInt(c.req.query('fournisseur') ?? '', 10) || null;
    const choisi = String(old(c, 'fournisseur_id', fournisseurChoisi));
    const auj = aujourdhui();

    const script = `
(function () {
    const corps = document.getElementById('lignes');
    const modele = document.getElementById('modele-ligne');
    const iso = ${js(nombre('|', locale))}.split('|'); // isole le nombre en arabe
    const fmt = n => iso[0] + n.toLocaleString('fr-FR').replace(/\\u202f|\\u00a0/g, ' ') + iso[1] + ' ' + ${js(t('MRU'))};
    const anciennes = ${js(old(c, 'lignes', []))};
    const plusQueLeTotal = ${js(t('Plus que le total !'))};
    let index = 0;

    function ajouter(valeurs = {}) {
        const ligne = modele.content.firstElementChild.cloneNode(true);
        ligne.querySelectorAll('[data-champ]').forEach(champ => {
            champ.name = \`lignes[\${index}][\${champ.dataset.champ}]\`;
            if (valeurs[champ.dataset.champ] !== undefined && valeurs[champ.dataset.champ] !== null) {
                champ.value = valeurs[champ.dataset.champ];
            }
        });
        index++;
        corps.appendChild(ligne);
        majLigne(ligne);
        calculer();
    }

    // Une matière choisie : la désignation n'est plus utile, la quantité devient obligatoire
    function majLigne(ligne) {
        const matiere = ligne.querySelector('[data-champ=matiere_id]');
        const designation = ligne.querySelector('[data-champ=designation]');
        const quantite = ligne.querySelector('[data-champ=quantite]');
        const choisie = matiere.value !== '';
        designation.disabled = choisie;
        if (choisie) designation.value = '';
        quantite.required = choisie;
        quantite.placeholder = choisie ? matiere.selectedOptions[0].dataset.unite : '';
    }

    function total() {
        let t = 0;
        corps.querySelectorAll('[data-champ=montant]').forEach(c => t += parseInt(c.value, 10) || 0);
        return t;
    }

    function calculer() {
        const t = total();
        const paye = parseInt(document.getElementById('paye_maintenant').value, 10) || 0;
        document.getElementById('total').textContent = fmt(t);
        document.getElementById('reste').textContent = paye > t ? plusQueLeTotal : fmt(t - paye);
    }

    corps.addEventListener('change', e => { if (e.target.dataset.champ === 'matiere_id') majLigne(e.target.closest('tr')); });
    corps.addEventListener('input', calculer);
    corps.addEventListener('click', e => {
        if (!e.target.hasAttribute('data-retirer')) return;
        if (corps.children.length > 1) e.target.closest('tr').remove();
        calculer();
    });
    document.getElementById('ajouter').addEventListener('click', () => ajouter());
    document.getElementById('paye_maintenant').addEventListener('input', calculer);
    document.getElementById('tout-payer').addEventListener('click', () => {
        document.getElementById('paye_maintenant').value = total();
        calculer();
    });

    if (anciennes && Object.keys(anciennes).length) Object.values(anciennes).forEach(v => ajouter(v || {}));
    else ajouter();
})();
`;

    return page(
        c,
        t('Nouvel achat'),
        <>
            <div class="entete">
                <div>
                    <h1>{t('Nouvel achat')}</h1>
                    <p>
                        <a href="/achats">{t('← Retour aux achats')}</a>
                    </p>
                </div>
            </div>

            <PremiereErreur c={c} />

            <form method="post" action="/achats" id="form-achat">
                <div class="grille g-2-1">
                    <div class="card">
                        <div class="grille g-2">
                            <div>
                                <label for="fournisseur_id">{t('Fournisseur')}</label>
                                <select id="fournisseur_id" name="fournisseur_id">
                                    <option value="">{t('— Choisir —')}</option>
                                    {fournisseurs.map((f) => (
                                        <option value={String(f.id)} selected={choisi === String(f.id)}>
                                            {f.nom}
                                        </option>
                                    ))}
                                </select>
                                <input
                                    type="text"
                                    name="nouveau_fournisseur"
                                    value={old(c, 'nouveau_fournisseur')}
                                    placeholder={t("ou nom d'un nouveau fournisseur")}
                                    aria-label={t('Nouveau fournisseur')}
                                    style="margin-top: 6px;"
                                />
                            </div>
                            <div>
                                <label for="date">{t('Date')}</label>
                                <input id="date" type="date" name="date" value={old(c, 'date', auj)} max={auj} required />
                            </div>
                        </div>

                        <h2 class="mt">{t('Ce qui a été acheté')}</h2>
                        <table class="saisie lignes-achat">
                            <thead>
                                <tr>
                                    <th>{t('Matière (entre dans le stock)')}</th>
                                    <th>{t('ou autre chose')}</th>
                                    <th class="right">{t('Quantité')}</th>
                                    <th class="right">{t('Montant (MRU)')}</th>
                                    <th></th>
                                </tr>
                            </thead>
                            <tbody id="lignes"></tbody>
                        </table>
                        <button type="button" class="btn btn-2 btn-sm mt" id="ajouter">
                            + {t('Ajouter une ligne')}
                        </button>
                        {matieres.length === 0 && (
                            <p class="muted" style="font-size: .9rem;">
                                {t('Pour que la farine, le sucre… entrent dans le stock,')} <a href="/stock/create">{t("créez d'abord les matières premières")}</a>.
                            </p>
                        )}

                        <label for="note">{t('Note (facultatif)')}</label>
                        <input id="note" type="text" name="note" value={old(c, 'note')} maxlength={255} placeholder={t('Exemple : numéro de facture')} />
                    </div>

                    <div class="card panier">
                        <h2>{t('Paiement')}</h2>
                        <div class="total-caisse">
                            <span>{t('Total')}</span>
                            <span id="total">{mru(0, locale)}</span>
                        </div>
                        <label for="paye_maintenant">{t('Payé maintenant (MRU)')}</label>
                        <input
                            id="paye_maintenant"
                            type="number"
                            name="paye_maintenant"
                            min="0"
                            step="1"
                            value={old(c, 'paye_maintenant')}
                            placeholder={t('0 = tout à crédit')}
                        />
                        <button type="button" class="btn btn-2 btn-sm mt" id="tout-payer">
                            {t('Tout payer')}
                        </button>
                        <div class="rendu">
                            <span>{t('Reste à payer')}</span>
                            <strong id="reste">{mru(0, locale)}</strong>
                        </div>
                        <button class="btn btn-lg mt">{t("Enregistrer l'achat")}</button>
                    </div>
                </div>
            </form>

            <template id="modele-ligne">
                <tr>
                    <td data-label={t('Matière (entre dans le stock)')}>
                        <select data-champ="matiere_id" aria-label={t('Matière')}>
                            <option value="">—</option>
                            {matieres.map((m) => (
                                <option value={String(m.id)} data-unite={m.unite}>
                                    {m.nom} ({m.unite})
                                </option>
                            ))}
                        </select>
                    </td>
                    <td data-label={t('ou autre chose')}>
                        <input type="text" data-champ="designation" placeholder={t('Emballages, réparation…')} aria-label={t('Désignation')} />
                    </td>
                    <td class="right" data-label={t('Quantité')}>
                        <input type="number" data-champ="quantite" min="0" step="any" class="qte-saisie" aria-label={t('Quantité')} />
                    </td>
                    <td class="right" data-label={t('Montant (MRU)')}>
                        <input type="number" data-champ="montant" min="0" step="1" class="qte-saisie" style="width: 110px;" required aria-label={t('Montant')} />
                    </td>
                    <td class="retirer">
                        <button type="button" class="btn btn-2 btn-sm" data-retirer="" aria-label={t('Retirer la ligne')}>
                            ✕
                        </button>
                    </td>
                </tr>
            </template>
        </>,
        script,
    );
});

/** Messages personnalisés des règles « required… » (le champ est vide), comme le 2e argument de validate(). */
function personnaliser(errors: Record<string, string>, saisie: Saisie, messages: Record<string, string>) {
    for (const cle of Object.keys(errors)) {
        const generique = cle.replace(/\.\d+(?=\.|$)/g, '.*');
        const valeur = lire(saisie, cle);
        const estVide = vide(valeur) || (Array.isArray(valeur) && valeur.length === 0);
        if (messages[generique] && estVide) errors[cle] = messages[generique];
    }
}

app.post('/achats', async (c) => {
    const t = c.var.t;
    const locale = c.var.locale;
    const db = c.env.DB;
    const saisie = await lireFormulaire(c);
    const v = await valider(c, saisie, {
        fournisseur_id: 'nullable|required_without:nouveau_fournisseur|exists:fournisseurs,id',
        nouveau_fournisseur: 'nullable|required_without:fournisseur_id|string|max:100',
        date: 'required|date_format:Y-m-d|before_or_equal:today',
        note: 'nullable|string|max:255',
        lignes: 'required|array|min:1',
        'lignes.*.matiere_id': 'nullable|exists:matieres,id',
        'lignes.*.designation': 'nullable|required_without:lignes.*.matiere_id|string|max:150',
        'lignes.*.quantite': 'nullable|required_with:lignes.*.matiere_id|numeric|gt:0|max:9999999',
        'lignes.*.montant': 'required|integer|min:0|max:100000000',
        paye_maintenant: 'nullable|integer|min:0',
    });
    if (!v.ok) {
        const choisir = t("Choisissez un fournisseur ou tapez le nom d'un nouveau fournisseur.");
        personnaliser(v.errors, saisie, {
            fournisseur_id: choisir,
            nouveau_fournisseur: choisir,
            lignes: t('Ajoutez au moins une ligne.'),
            'lignes.*.designation': t("Chaque ligne a besoin d'une matière ou d'une désignation."),
            'lignes.*.quantite': t('Indiquez la quantité achetée pour chaque matière (elle entre dans le stock).'),
            'lignes.*.montant': t('Indiquez le montant de chaque ligne.'),
        });
        return refuser(c, v.errors, saisie, '/achats/create');
    }

    type Ligne = { matiere_id?: string | null; designation?: string | null; quantite?: string | null; montant: string };
    const lignes: Ligne[] = Array.isArray(v.data.lignes) ? v.data.lignes : Object.values(v.data.lignes ?? {});
    const total = lignes.reduce((s, l) => s + parseInt(String(l.montant), 10), 0);
    const payeMaintenant = vide(v.data.paye_maintenant) ? 0 : parseInt(String(v.data.paye_maintenant), 10);
    if (payeMaintenant > total) {
        throw new ErreurValidation(
            {
                paye_maintenant: t("Le montant payé (:paye) dépasse le total de l'achat (:total).", {
                    paye: mru(payeMaintenant, locale),
                    total: mru(total, locale),
                }),
            },
            saisie,
        );
    }

    const userId = c.var.user!.id;
    const now = maintenant();
    const date = String(v.data.date);

    // Fournisseur choisi, ou nouveau (créé s'il n'existe pas encore)
    let nomFournisseur: string;
    const instructions: D1PreparedStatement[] = [];
    let idFournisseur: string; // expression SQL
    const paramsFournisseur: unknown[] = [];
    if (!vide(v.data.fournisseur_id)) {
        const f = await db.prepare('SELECT id, nom FROM fournisseurs WHERE id = ?').bind(Number(v.data.fournisseur_id)).first<Fournisseur>();
        if (!f) return c.notFound();
        nomFournisseur = f.nom;
        idFournisseur = '?';
        paramsFournisseur.push(f.id);
    } else {
        nomFournisseur = String(v.data.nouveau_fournisseur).trim();
        instructions.push(
            db.prepare('INSERT INTO fournisseurs (nom, created_at, updated_at) VALUES (?, ?, ?) ON CONFLICT(nom) DO NOTHING').bind(nomFournisseur, now, now),
        );
        idFournisseur = '(SELECT id FROM fournisseurs WHERE nom = ?)';
        paramsFournisseur.push(nomFournisseur);
    }

    // Tout est enregistré dans un seul batch (une transaction D1) : l'achat est le dernier créé, d'où MAX(id)
    const ACHAT = '(SELECT MAX(id) FROM achats)';
    const indexAchat = instructions.length;
    instructions.push(
        db
            .prepare(`INSERT INTO achats (fournisseur_id, user_id, date, total, note, created_at, updated_at) VALUES (${idFournisseur}, ?, ?, ?, ?, ?, ?) RETURNING id`)
            .bind(...paramsFournisseur, userId, date, total, (v.data.note as string | null) ?? null, now, now),
    );

    for (const ligne of lignes) {
        const matiereId = vide(ligne.matiere_id) ? null : Number(ligne.matiere_id);
        const quantite = vide(ligne.quantite) ? null : enNombre(ligne.quantite);
        const montant = parseInt(String(ligne.montant), 10);
        if (matiereId !== null) {
            instructions.push(
                db
                    .prepare(
                        `INSERT INTO achat_lignes (achat_id, matiere_id, designation, quantite, montant, created_at, updated_at)
                         VALUES (${ACHAT}, ?, (SELECT nom FROM matieres WHERE id = ?), ?, ?, ?, ?)`,
                    )
                    .bind(matiereId, matiereId, quantite, montant, now, now),
            );
            // La matière achetée entre dans le stock
            instructions.push(
                ...instructionsMouvement(db, matiereId, 'entree', quantite!, userId, { sql: `'Achat n° ' || ${ACHAT} || ' – ' || ?`, params: [nomFournisseur] }, now),
            );
        } else {
            instructions.push(
                db
                    .prepare(
                        `INSERT INTO achat_lignes (achat_id, matiere_id, designation, quantite, montant, created_at, updated_at)
                         VALUES (${ACHAT}, NULL, ?, ?, ?, ?, ?)`,
                    )
                    .bind(String(ligne.designation).trim(), quantite, montant, now, now),
            );
        }
    }

    if (payeMaintenant > 0) {
        instructions.push(
            db
                .prepare(`INSERT INTO paiements_achat (achat_id, user_id, date, montant, created_at, updated_at) VALUES (${ACHAT}, ?, ?, ?, ?, ?)`)
                .bind(userId, date, payeMaintenant, now, now),
        );
    }

    const resultats = await db.batch<{ id: number }>(instructions);
    const achatId = resultats[indexAchat].results[0].id;
    const reste = total - payeMaintenant;

    return rediriger(
        c,
        `/achats/${achatId}`,
        t('Achat enregistré : :total.', { total: mru(total, locale) }) +
            ' ' +
            (reste > 0 ? t('Reste à payer : :reste.', { reste: mru(reste, locale) }) : t('Payé en entier.')),
    );
});

// ---------- Détail d'un achat ----------

app.get('/achats/:id{[0-9]+}', async (c) => {
    const t = c.var.t;
    const locale = c.var.locale;
    const db = c.env.DB;
    const achat = await trouverAchat(c);
    if (!achat) return c.notFound();
    const [fournisseur, auteur, lignesRes, paiementsRes] = await Promise.all([
        db.prepare('SELECT * FROM fournisseurs WHERE id = ?').bind(achat.fournisseur_id).first<Fournisseur>(),
        achat.user_id ? db.prepare('SELECT name FROM users WHERE id = ?').bind(achat.user_id).first<{ name: string }>() : Promise.resolve(null),
        db
            .prepare(
                `SELECT l.*, m.unite AS unite FROM achat_lignes l LEFT JOIN matieres m ON m.id = l.matiere_id
                 WHERE l.achat_id = ? ORDER BY l.id`,
            )
            .bind(achat.id)
            .all<{ id: number; matiere_id: number | null; designation: string; quantite: number | null; montant: number; unite: string | null }>(),
        db
            .prepare(
                `SELECT p.*, u.name AS user_name FROM paiements_achat p LEFT JOIN users u ON u.id = p.user_id
                 WHERE p.achat_id = ? ORDER BY p.date, p.id`,
            )
            .bind(achat.id)
            .all<{ id: number; date: string; montant: number; user_name: string | null }>(),
    ]);
    const lignes = lignesRes.results;
    const paiements = paiementsRes.results;
    const reste = achat.total - achat.paye;
    const auj = aujourdhui();

    return page(
        c,
        t('Achat n° :id', { id: achat.id }),
        <>
            <div class="entete">
                <div>
                    <h1>
                        {t('Achat n° :id', { id: achat.id })} · {fournisseur?.nom}
                    </h1>
                    <p>
                        <a href="/achats">{t('← Retour aux achats')}</a>
                        {' · '}
                        {format(achat.date, 'd/m/Y')}
                        {auteur && <> · {t('saisi par :nom', { nom: auteur.name })}</>}
                    </p>
                </div>
                <a href={`/achats/create?fournisseur=${achat.fournisseur_id}`} class="btn btn-2">
                    + {t('Autre achat chez ce fournisseur')}
                </a>
            </div>

            <PremiereErreur c={c} />

            <div class="grille g-4">
                <div class="card tuile">
                    <div class="label">{t('Total')}</div>
                    <div class="valeur">{mru(achat.total, locale)}</div>
                </div>
                <div class="card tuile">
                    <div class="label">{t('Payé')}</div>
                    <div class="valeur">{mru(achat.paye, locale)}</div>
                </div>
                <div class="card tuile">
                    <div class="label">{t('Reste à payer')}</div>
                    <div class="valeur">{mru(reste, locale)}</div>
                    <div class="detail">
                        {reste > 0 ? <span class="badge alerte">⚠ {t('À payer')}</span> : <span class="badge ok">✓ {t('Payé en entier')}</span>}
                    </div>
                </div>
            </div>

            <div class="grille g-2 mt" style="align-items: start;">
                <div class="card">
                    <h2>{t('Détail')}</h2>
                    <table>
                        <thead>
                            <tr>
                                <th>{t('Désignation')}</th>
                                <th class="right">{t('Quantité')}</th>
                                <th class="right">{t('Montant')}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {lignes.map((ligne) => (
                                <tr>
                                    <td>
                                        {ligne.designation}
                                        {ligne.matiere_id && (
                                            <>
                                                {' '}
                                                <span class="badge">{t('entré en stock')}</span>
                                            </>
                                        )}
                                    </td>
                                    <td class="right nowrap">{ligne.quantite !== null ? `${qte(ligne.quantite, locale)} ${ligne.unite ?? ''}` : '—'}</td>
                                    <td class="right nowrap">{mru(ligne.montant, locale)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    {achat.note && <p class="muted">{t('Note : :note', { note: achat.note })}</p>}
                </div>

                <div class="card">
                    <h2>{t('Paiements')}</h2>
                    {paiements.length === 0 ? (
                        <p class="muted">{t('Aucun paiement : tout est à crédit.')}</p>
                    ) : (
                        <table>
                            <tbody>
                                {paiements.map((p) => (
                                    <tr>
                                        <td>{format(p.date, 'd/m/Y')}</td>
                                        <td class="muted">{p.user_name}</td>
                                        <td class="right nowrap">{mru(p.montant, locale)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}

                    {reste > 0 && (
                        <form method="post" action={`/achats/${achat.id}/paiements`} class="mt">
                            <div class="grille g-2">
                                <div>
                                    <label for="montant">{t('Montant payé (MRU)')}</label>
                                    <input id="montant" type="number" name="montant" min="1" max={String(reste)} step="1" value={String(old(c, 'montant', reste))} required />
                                </div>
                                <div>
                                    <label for="date">{t('Date')}</label>
                                    <input id="date" type="date" name="date" value={old(c, 'date', auj)} max={auj} required />
                                </div>
                            </div>
                            <button class="btn mt">{t('Enregistrer le paiement')}</button>
                        </form>
                    )}
                </div>
            </div>

            <form
                method="post"
                action={`/achats/${achat.id}`}
                class="mt"
                onsubmit={`return confirm(${js(
                    t("Supprimer l'achat n° :id ? Les quantités entrées en stock seront retirées et les paiements effacés.", { id: achat.id }),
                )})`}
            >
                <Methode m="DELETE" />
                <button class="btn btn-danger btn-sm">{t('Supprimer cet achat')}</button>
            </form>
        </>,
    );
});

// ---------- Paiement d'un achat ----------

app.post('/achats/:id{[0-9]+}/paiements', async (c) => {
    const t = c.var.t;
    const locale = c.var.locale;
    const db = c.env.DB;
    const achat = await trouverAchat(c);
    if (!achat) return c.notFound();
    const reste = achat.total - achat.paye;
    const maximum = Math.max(1, reste);

    const saisie = await lireFormulaire(c);
    const v = await valider(c, saisie, {
        montant: `required|integer|min:1|max:${maximum}`,
        date: 'required|date_format:Y-m-d|before_or_equal:today',
    });
    if (!v.ok) {
        // Message personnalisé de la règle max (« montant.max » dans Laravel)
        const texte = String(saisie.montant ?? '');
        if (v.errors.montant && /^-?\d+$/.test(texte) && Number(texte) >= 1 && Number(texte) > maximum) {
            v.errors.montant = t('Le paiement dépasse le reste à payer (:reste).', { reste: mru(reste, locale) });
        }
        return refuser(c, v.errors, saisie, `/achats/${achat.id}`);
    }

    if (reste <= 0) {
        return retour(c, { erreur: t('Cet achat est déjà payé en entier.') }, `/achats/${achat.id}`);
    }

    const montant = parseInt(String(v.data.montant), 10);
    const now = maintenant();
    // Enregistré seulement si le reste n'a pas changé entre-temps (deux paiements en même temps)
    const ajout = await db
        .prepare(
            `INSERT INTO paiements_achat (achat_id, user_id, date, montant, created_at, updated_at)
             SELECT ?, ?, ?, ?, ?, ? WHERE (SELECT total FROM achats WHERE id = ?) - (SELECT COALESCE(SUM(montant), 0) FROM paiements_achat WHERE achat_id = ?) >= ?`,
        )
        .bind(achat.id, c.var.user!.id, String(v.data.date), montant, now, now, achat.id, achat.id, montant)
        .run();
    if (!ajout.meta.changes) {
        const maj = await trouverAchat(c);
        const resteActuel = maj ? maj.total - maj.paye : 0;
        return refuser(c, { montant: t('Le paiement dépasse le reste à payer (:reste).', { reste: mru(resteActuel, locale) }) }, saisie, `/achats/${achat.id}`);
    }

    const nouveauReste = reste - montant;
    return retour(
        c,
        {
            succes:
                t('Paiement de :montant enregistré.', { montant: mru(montant, locale) }) +
                ' ' +
                (nouveauReste > 0 ? t('Reste à payer : :reste.', { reste: mru(nouveauReste, locale) }) : t('Achat payé en entier.')),
        },
        `/achats/${achat.id}`,
    );
});

// ---------- Suppression d'un achat ----------

app.delete('/achats/:id{[0-9]+}', async (c) => {
    const t = c.var.t;
    const locale = c.var.locale;
    const db = c.env.DB;
    const achat = await trouverAchat(c);
    if (!achat) return c.notFound();
    const userId = c.var.user!.id;

    for (let essai = 0; ; essai++) {
        const { results: lignes } = await db
            .prepare(
                `SELECT l.quantite, m.id AS matiere_id, m.nom, m.unite, m.stock
                 FROM achat_lignes l JOIN matieres m ON m.id = l.matiere_id
                 WHERE l.achat_id = ? ORDER BY l.id`,
            )
            .bind(achat.id)
            .all<{ quantite: number | null; matiere_id: number; nom: string; unite: string; stock: number }>();

        // On retire du stock ce que l'achat y avait ajouté (refusé si la matière a déjà été utilisée)
        const stocks = new Map<number, number>();
        const now = maintenant();
        const instructions: D1PreparedStatement[] = [];
        for (const ligne of lignes) {
            if (!ligne.quantite) continue;
            const stock = stocks.get(ligne.matiere_id) ?? ligne.stock;
            const nouveau = arrondi3(stock - ligne.quantite);
            if (nouveau < 0) {
                throw new ErreurValidation({
                    quantite: t('Stock insuffisant : il reste :quantite :unite de :nom. Si le stock réel est différent, faites un inventaire.', {
                        quantite: qte(stock, locale),
                        unite: ligne.unite,
                        nom: ligne.nom,
                    }),
                });
            }
            stocks.set(ligne.matiere_id, nouveau);
            instructions.push(...instructionsMouvement(db, ligne.matiere_id, 'sortie', ligne.quantite, userId, { sql: '?', params: [`Annulation de l'achat n° ${achat.id}`] }, now));
        }
        instructions.push(
            db.prepare('DELETE FROM paiements_achat WHERE achat_id = ?').bind(achat.id),
            db.prepare('DELETE FROM achat_lignes WHERE achat_id = ?').bind(achat.id),
            db.prepare('DELETE FROM achats WHERE id = ?').bind(achat.id),
        );

        try {
            await db.batch(instructions);
            break;
        } catch (e) {
            // Le stock a changé entre la lecture et l'écriture : on recommence avec les nouvelles valeurs
            if (essai < 2 && String(e).includes('NOT NULL')) continue;
            throw e;
        }
    }

    return rediriger(c, '/achats', t('Achat n° :id supprimé, stock corrigé.', { id: achat.id }));
});

export default app;
