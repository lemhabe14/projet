// Affichage des montants, quantités et dates (équivalents de mru(), qte(), Carbon::format/isoFormat).
import type { Locale } from './i18n';

/** En arabe, isole un nombre pour que « 12 500 » ne soit pas lu « 500 12 ». */
export function nombre(texte: string, locale: Locale): string {
    return locale === 'ar' ? `⁦${texte}⁩` : texte;
}

function milliers(entier: string): string {
    return entier.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

/** 12500 → « 12 500 MRU » (ou « 12 500 أوقية »). */
export function mru(montant: number | null | undefined, locale: Locale): string {
    const n = Math.round(Number(montant ?? 0));
    const texte = (n < 0 ? '-' : '') + milliers(String(Math.abs(n)));
    return nombre(texte, locale) + ' ' + (locale === 'ar' ? 'أوقية' : 'MRU');
}

/** Quantité sans zéros inutiles : 12, 2,5, 0,125 (3 décimales au plus). */
export function qte(quantite: number | string | null | undefined, locale: Locale): string {
    const n = Number(quantite ?? 0);
    const [ent, dec] = Math.abs(n).toFixed(3).split('.');
    let texte = (n < 0 && Number(Math.abs(n).toFixed(3)) !== 0 ? '-' : '') + milliers(ent);
    const d = dec.replace(/0+$/, '');
    if (d) texte += ',' + d;
    return nombre(texte, locale);
}

/** Arrondit à 3 décimales (stock des matières). */
export function arrondi3(n: number): number {
    return Math.round(n * 1000) / 1000;
}

// ---------- Dates (fuseau UTC, comme l'application Laravel) ----------

/** Accepte « AAAA-MM-JJ », « AAAA-MM-JJ HH:MM:SS » (UTC) ou un Date. */
export function versDate(d: string | Date): Date {
    if (d instanceof Date) return d;
    if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return new Date(d + 'T00:00:00Z');
    if (/^\d{4}-\d{2}$/.test(d)) return new Date(d + '-01T00:00:00Z');
    return new Date(d.replace(' ', 'T') + (/[zZ]|[+-]\d\d:?\d\d$/.test(d) ? '' : 'Z'));
}

const deux = (n: number) => String(n).padStart(2, '0');

/** Comme Carbon::format : jetons Y, m, d, H, i, s. Exemple : format(d, 'd/m/Y H:i'). */
export function format(d: string | Date, motif: string): string {
    const x = versDate(d);
    const v: Record<string, string> = {
        Y: String(x.getUTCFullYear()),
        m: deux(x.getUTCMonth() + 1),
        d: deux(x.getUTCDate()),
        H: deux(x.getUTCHours()),
        i: deux(x.getUTCMinutes()),
        s: deux(x.getUTCSeconds()),
    };
    return motif.replace(/[YmdHis]/g, (j) => v[j]);
}

function intl(locale: Locale, options: Intl.DateTimeFormatOptions) {
    return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-u-nu-latn' : 'fr-FR', { timeZone: 'UTC', ...options });
}

/**
 * Comme Carbon::isoFormat avec la langue choisie. Jetons : dddd (jeudi), ddd (jeu.), D (3),
 * DD (03), MMMM (décembre), MMM (déc.), MM (12), YYYY (2026), HH, mm.
 * Exemples : isoFormat(d, 'dddd D MMMM YYYY', 'fr') → « jeudi 3 décembre 2026 ».
 */
export function isoFormat(d: string | Date, motif: string, locale: Locale): string {
    const x = versDate(d);
    const jetons: Record<string, () => string> = {
        dddd: () => intl(locale, { weekday: 'long' }).format(x),
        ddd: () => intl(locale, { weekday: 'short' }).format(x),
        MMMM: () => intl(locale, { month: 'long' }).format(x),
        MMM: () => intl(locale, { month: 'short' }).format(x),
        YYYY: () => String(x.getUTCFullYear()),
        MM: () => deux(x.getUTCMonth() + 1),
        DD: () => deux(x.getUTCDate()),
        D: () => String(x.getUTCDate()),
        HH: () => deux(x.getUTCHours()),
        mm: () => deux(x.getUTCMinutes()),
    };
    return motif.replace(/dddd|ddd|MMMM|MMM|YYYY|MM|DD|D|HH|mm/g, (j) => jetons[j]());
}

/** Date du jour « AAAA-MM-JJ » (UTC), avec un décalage en jours. */
export function aujourdhui(decalageJours = 0): string {
    const x = new Date();
    x.setUTCDate(x.getUTCDate() + decalageJours);
    return x.toISOString().slice(0, 10);
}

/** Ajoute des jours à une date « AAAA-MM-JJ ». */
export function ajouterJours(date: string, jours: number): string {
    const x = versDate(date);
    x.setUTCDate(x.getUTCDate() + jours);
    return x.toISOString().slice(0, 10);
}

/** Horodatage « AAAA-MM-JJ HH:MM:SS » (UTC), format des colonnes created_at. */
export function maintenant(): string {
    return new Date().toISOString().slice(0, 19).replace('T', ' ');
}

/** Mois « AAAA-MM » (courant, ou décalé de n mois). */
export function moisCourant(decalage = 0): string {
    const x = new Date();
    x.setUTCDate(1);
    x.setUTCMonth(x.getUTCMonth() + decalage);
    return x.toISOString().slice(0, 7);
}

/** Premier et dernier jour d'un mois « AAAA-MM ». */
export function bornesMois(mois: string): { debut: string; fin: string } {
    const [a, m] = mois.split('-').map(Number);
    const fin = new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10);
    return { debut: `${mois}-01`, fin };
}
