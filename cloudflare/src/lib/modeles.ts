// Constantes et règles métier partagées (équivalents des modèles Laravel : Vente, Commande, Matiere…).
import type { Context } from 'hono';
import type { Env } from '../types';
import type { Traduire, Locale } from './i18n';
import { arrondi3, aujourdhui, isoFormat, maintenant, qte } from './format';

// ---------- Erreur de validation lancée depuis le code métier ----------

/**
 * Équivalent de ValidationException::withMessages([...]).
 * Lancée dans une route, elle renvoie à la page précédente avec les erreurs et la saisie (voir index.tsx).
 */
export class ErreurValidation extends Error {
    constructor(
        public errors: Record<string, string>,
        public saisie: Record<string, unknown> = {},
    ) {
        super(Object.values(errors)[0] ?? 'Validation');
    }
}

// ---------- Ventes ----------

export const MODES_PAIEMENT: Record<string, string> = {
    especes: 'Espèces',
    bankily: 'Bankily',
    masrvi: 'Masrvi',
    sedad: 'Sedad',
};

export const libelleMode = (mode: string, t: Traduire) => t(MODES_PAIEMENT[mode] ?? mode);

// ---------- Commandes ----------

export const STATUTS_COMMANDE: Record<string, string> = {
    a_preparer: 'À préparer',
    prete: 'Prête',
    retiree: 'Retirée',
    annulee: 'Annulée',
};

export const libelleStatut = (statut: string, t: Traduire) => t(STATUTS_COMMANDE[statut] ?? statut);

/** Commande pas encore retirée ni annulée. */
export const estEnCours = (statut: string) => statut === 'a_preparer' || statut === 'prete';

/** « Aujourd'hui », « Demain », « En retard » ou la date courte (« Ven. 5 déc. »). */
export function quand(cmd: { date_retrait: string; statut: string }, t: Traduire, locale: Locale): string {
    const auj = aujourdhui();
    if (estEnCours(cmd.statut) && cmd.date_retrait < auj) return t('En retard');
    if (cmd.date_retrait === auj) return t("Aujourd'hui");
    if (cmd.date_retrait === aujourdhui(1)) return t('Demain');
    const s = isoFormat(cmd.date_retrait, 'ddd D MMM', locale);
    return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Total déjà payé pour une commande (acompte + solde, enregistrés comme ventes). */
export async function payeCommande(db: D1Database, commandeId: number): Promise<number> {
    const r = await db.prepare('SELECT COALESCE(SUM(total), 0) AS s FROM ventes WHERE commande_id = ?').bind(commandeId).first<{ s: number }>();
    return r?.s ?? 0;
}

/**
 * Encaisse un montant pour une commande : enregistré comme une vente (une ligne),
 * il compte dans le chiffre d'affaires et la clôture de caisse du jour.
 * libelle : « Acompte » ou « Solde » (texte enregistré en français, comme la version Laravel).
 */
export async function encaisserCommande(
    db: D1Database,
    cmd: { id: number; client: string },
    montant: number,
    mode: string,
    userId: number | null,
    libelle: string,
): Promise<number> {
    const now = maintenant();
    const vente = await db
        .prepare(
            'INSERT INTO ventes (user_id, commande_id, total, mode_paiement, montant_recu, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id',
        )
        .bind(userId, cmd.id, montant, mode, mode === 'especes' ? montant : null, now, now)
        .first<{ id: number }>();
    await db
        .prepare(
            'INSERT INTO vente_lignes (vente_id, produit_id, nom, prix_unitaire, quantite, total, created_at, updated_at) VALUES (?, NULL, ?, ?, 1, ?, ?, ?)',
        )
        .bind(vente!.id, `${libelle} commande n° ${cmd.id} – ${cmd.client}`, montant, montant, now, now)
        .run();
    return vente!.id;
}

// ---------- Stock des matières premières ----------

export const UNITES = ['kg', 'g', 'L', 'sac', 'bouteille', 'paquet', 'pièce'];

export const TYPES_MOUVEMENT: Record<string, string> = {
    entree: 'Entrée',
    sortie: 'Sortie',
    inventaire: 'Inventaire',
    production: 'Production',
};

export const libelleType = (type: string, t: Traduire) => t(TYPES_MOUVEMENT[type] ?? type);

export type Matiere = { id: number; nom: string; unite: string; stock: number; seuil_alerte: number | null };

/** ok, bas ou epuise */
export function etatMatiere(m: { stock: number; seuil_alerte: number | null }): 'ok' | 'bas' | 'epuise' {
    if (m.stock <= 0) return 'epuise';
    return m.seuil_alerte !== null && m.stock <= m.seuil_alerte ? 'bas' : 'ok';
}

/** Condition SQL des matières en alerte (à utiliser dans un WHERE). */
export const SQL_EN_ALERTE = '(stock <= 0 OR (seuil_alerte IS NOT NULL AND stock <= seuil_alerte))';

/**
 * Enregistre un mouvement de stock et met à jour la matière.
 * entree / sortie : quantite positive. inventaire : quantite = stock compté.
 * production : quantite = variation (négative quand la production utilise la matière).
 * Lance ErreurValidation({ quantite }) si le stock deviendrait négatif, sauf pour la production :
 * la fabrication a eu lieu, c'est le stock noté qui est faux et un inventaire le corrigera.
 */
export async function mouvementStock(
    c: Context<Env>,
    matiereId: number,
    type: 'entree' | 'sortie' | 'inventaire' | 'production',
    quantite: number,
    userId: number | null,
    note: string | null = null,
    productionId: number | null = null,
): Promise<{ stock: number }> {
    const db = c.env.DB;
    for (let essai = 0; essai < 3; essai++) {
        const m = await db.prepare('SELECT id, nom, unite, stock FROM matieres WHERE id = ?').bind(matiereId).first<Matiere>();
        if (!m) throw new Error('Matière introuvable');
        const variation =
            type === 'entree' ? quantite : type === 'sortie' ? -quantite : type === 'production' ? quantite : quantite - m.stock;
        const nouveau = arrondi3(m.stock + variation);
        if (nouveau < 0 && type !== 'production') {
            throw new ErreurValidation({
                quantite: c.var.t(
                    'Stock insuffisant : il reste :quantite :unite de :nom. Si le stock réel est différent, faites un inventaire.',
                    { quantite: qte(m.stock, c.var.locale), unite: m.unite, nom: m.nom },
                ),
            });
        }
        const now = maintenant();
        // Mise à jour seulement si le stock n'a pas changé entre-temps (sinon on recommence)
        const [maj] = await db.batch([
            db.prepare('UPDATE matieres SET stock = ?, updated_at = ? WHERE id = ? AND stock = ?').bind(nouveau, now, m.id, m.stock),
            db
                .prepare(
                    `INSERT INTO mouvements_stock (matiere_id, user_id, type, quantite, stock_apres, note, production_id, created_at, updated_at)
                     SELECT ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE changes() > 0`,
                )
                .bind(m.id, userId, type, arrondi3(variation), nouveau, note, productionId, now, now),
        ]);
        if (maj.meta.changes > 0) return { stock: nouveau };
    }
    throw new Error('Le stock a changé pendant l\'enregistrement, réessayez.');
}

// ---------- Achats ----------

/** Montant total dû aux fournisseurs (tous, ou un seul). */
export async function resteDuTotal(db: D1Database, fournisseurId?: number): Promise<number> {
    const filtre = fournisseurId ? ' WHERE fournisseur_id = ?' : '';
    const achats = db.prepare('SELECT COALESCE(SUM(total), 0) AS s FROM achats' + filtre);
    const paiements = db.prepare(
        'SELECT COALESCE(SUM(p.montant), 0) AS s FROM paiements_achat p JOIN achats a ON a.id = p.achat_id' +
            (fournisseurId ? ' WHERE a.fournisseur_id = ?' : ''),
    );
    const [a, p] = await db.batch<{ s: number }>(fournisseurId ? [achats.bind(fournisseurId), paiements.bind(fournisseurId)] : [achats, paiements]);
    return (a.results[0]?.s ?? 0) - (p.results[0]?.s ?? 0);
}

/** Expression SQL du montant payé d'un achat (alias de table « achats »). */
export const SQL_PAYE_ACHAT = '(SELECT COALESCE(SUM(montant), 0) FROM paiements_achat WHERE paiements_achat.achat_id = achats.id)';

// ---------- Dépenses ----------

export const CATEGORIES_DEPENSE: Record<string, string> = {
    loyer: 'Loyer',
    electricite: 'Électricité',
    eau: 'Eau',
    salaires: 'Salaires',
    transport: 'Transport',
    entretien: 'Entretien et réparations',
    impots: 'Impôts et taxes',
    autre: 'Autre',
};

export const libelleCategorieDepense = (cat: string, t: Traduire) => t(CATEGORIES_DEPENSE[cat] ?? cat);
