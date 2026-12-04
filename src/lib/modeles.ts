// Constantes et règles métier partagées (ventes, stock, achats, dépenses).
import type { Context } from 'hono';
import type { Env } from '../types';
import type { Traduire } from './i18n';
import { arrondi3, maintenant, qte } from './format';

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

// ---------- Stock des matières premières ----------

export const UNITES = ['kg', 'g', 'L', 'sac', 'bouteille', 'paquet', 'pièce'];

export const TYPES_MOUVEMENT: Record<string, string> = {
    entree: 'Entrée',
    sortie: 'Sortie',
    inventaire: 'Inventaire',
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
 * Lance ErreurValidation({ quantite }) si le stock deviendrait négatif.
 */
export async function mouvementStock(
    c: Context<Env>,
    matiereId: number,
    type: 'entree' | 'sortie' | 'inventaire',
    quantite: number,
    userId: number | null,
    note: string | null = null,
): Promise<{ stock: number }> {
    const db = c.env.DB;
    for (let essai = 0; essai < 3; essai++) {
        const m = await db.prepare('SELECT id, nom, unite, stock FROM matieres WHERE id = ?').bind(matiereId).first<Matiere>();
        if (!m) throw new Error('Matière introuvable');
        const variation = type === 'entree' ? quantite : type === 'sortie' ? -quantite : quantite - m.stock;
        const nouveau = arrondi3(m.stock + variation);
        if (nouveau < 0) {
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
                    `INSERT INTO mouvements_stock (matiere_id, user_id, type, quantite, stock_apres, note, created_at, updated_at)
                     SELECT ?, ?, ?, ?, ?, ?, ?, ? WHERE changes() > 0`,
                )
                .bind(m.id, userId, type, arrondi3(variation), nouveau, note, now, now),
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
