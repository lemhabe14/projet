// Lecture des formulaires et validation, sur le modèle de Laravel ($request->validate()).
import type { Context } from 'hono';
import type { Env } from '../types';
import { remplacer, type Locale } from './i18n';
import { versDate } from './format';
import MESSAGES from '../lang/validation.json';

export type Saisie = Record<string, any>;

// ---------- Lecture du formulaire ----------

/**
 * Lit le corps d'un formulaire en gérant les noms à crochets comme PHP :
 * « lignes[0][quantite] » → { lignes: { 0: { quantite } } } (les listes deviennent des tableaux),
 * « ids[] » → { ids: [...] }. Les champs vides deviennent null (comme Laravel).
 */
export async function lireFormulaire(c: Context<Env>): Promise<Saisie> {
    const type = c.req.header('content-type') ?? '';
    if (!type.includes('form')) return {};
    const fd = await c.req.formData();
    const racine: Saisie = {};
    for (const [nom, brut] of fd.entries()) {
        if (typeof brut !== 'string') continue;
        const texte = brut.trim();
        const valeur = texte === '' ? null : texte;
        const morceaux = nom.replace(/\]/g, '').split('[');
        let noeud: any = racine;
        morceaux.forEach((m, i) => {
            const dernier = i === morceaux.length - 1;
            if (m === '') {
                // « champ[] » : ajoute à la liste
                return;
            }
            const suivantVide = morceaux[i + 1] === '';
            if (dernier || (suivantVide && i + 1 === morceaux.length - 1)) {
                if (suivantVide) {
                    noeud[m] = Array.isArray(noeud[m]) ? noeud[m] : [];
                    noeud[m].push(valeur);
                } else {
                    noeud[m] = valeur;
                }
                return;
            }
            if (typeof noeud[m] !== 'object' || noeud[m] === null) noeud[m] = {};
            noeud = noeud[m];
        });
    }
    return enTableaux(racine);
}

/** Transforme les objets aux clés 0, 1, 2… en tableaux (en gardant l'ordre des clés). */
function enTableaux(v: any): any {
    if (Array.isArray(v)) return v.map(enTableaux);
    if (v && typeof v === 'object') {
        const cles = Object.keys(v);
        const sortie: any = {};
        for (const k of cles) sortie[k] = enTableaux(v[k]);
        if (cles.length && cles.every((k) => /^\d+$/.test(k))) {
            return cles.sort((a, b) => Number(a) - Number(b)).map((k) => sortie[k]);
        }
        return sortie;
    }
    return v;
}

/** Valeur d'un chemin « a.b.0.c ». */
export function lire(saisie: any, chemin: string): any {
    return chemin.split('.').reduce((n, k) => (n === null || n === undefined ? undefined : n[k]), saisie);
}

// ---------- Validation ----------

/**
 * Règles comme Laravel, en texte : 'required|integer|min:1', ou en liste.
 * Règles gérées : required, required_if:champ,valeur, required_with:champs, required_without:champs,
 * nullable, sometimes, integer, numeric, string, boolean, array, email, min:n, max:n, gt:n,
 * in:a,b,c, date_format:Y-m-d|Y-m|H:i, before_or_equal:today|tomorrow|AAAA-MM-JJ|champ, after_or_equal:…,
 * exists:table,colonne, unique:table,colonne[,idIgnoré], distinct.
 * Les champs « lignes.*.quantite » sont vérifiés pour chaque ligne.
 */
export type Regles = Record<string, string | string[]>;

export type Resultat = { ok: true; data: Saisie } | { ok: false; errors: Record<string, string> };

const IMPLICITES = ['required', 'required_if', 'required_with', 'required_without'];

function vide(v: unknown): boolean {
    return v === null || v === undefined || (typeof v === 'string' && v.trim() === '') || (Array.isArray(v) && v.length === 0);
}

function nomChamp(cle: string, locale: Locale): string {
    const attributs = (MESSAGES as any)[locale].attributes as Record<string, string>;
    if (attributs[cle]) return attributs[cle];
    const generique = cle.replace(/\.\d+(?=\.|$)/g, '.*');
    if (attributs[generique]) return attributs[generique];
    return cle.split('.').pop()!.replace(/_/g, ' ');
}

function message(regle: string, type: 'numeric' | 'string' | 'array', locale: Locale): string {
    const m = (MESSAGES as any)[locale][regle];
    if (!m) return locale === 'ar' ? 'قيمة :attribute غير صالحة.' : 'Le champ :attribute n\'est pas valide.';
    return typeof m === 'string' ? m : m[type] ?? m.numeric;
}

/** Développe « lignes.*.quantite » en « lignes.0.quantite », « lignes.1.quantite »… */
function developper(cle: string, saisie: Saisie): string[] {
    if (!cle.includes('*')) return [cle];
    const i = cle.indexOf('*');
    const avant = cle.slice(0, i - 1);
    const apres = cle.slice(i + 1);
    const liste = lire(saisie, avant);
    if (!liste || typeof liste !== 'object') return [];
    return Object.keys(liste).flatMap((k) => developper(`${avant}.${k}${apres}`, saisie));
}

/** Pour les paramètres « lignes.*.x » : remplace * par l'indice de la ligne en cours. */
function resoudre(param: string, cleConcrete: string): string {
    if (!param.includes('*')) return param;
    const indices = cleConcrete.match(/\.(\d+)(?=\.|$)/g)?.map((s) => s.slice(1)) ?? [];
    let n = 0;
    return param.replace(/\*/g, () => indices[n++] ?? '*');
}

function dateLimite(param: string, saisie: Saisie): { date: Date; libelle: string } | null {
    const auj = new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z');
    if (param === 'today') return { date: auj, libelle: 'today' };
    if (param === 'tomorrow') return { date: new Date(auj.getTime() + 86400000), libelle: 'tomorrow' };
    if (param === 'yesterday') return { date: new Date(auj.getTime() - 86400000), libelle: 'yesterday' };
    if (/^\d{4}-\d{2}(-\d{2})?$/.test(param)) return { date: versDate(param), libelle: param };
    const autre = lire(saisie, param);
    if (typeof autre === 'string' && /^\d{4}-\d{2}(-\d{2})?/.test(autre)) return { date: versDate(autre), libelle: autre };
    return null;
}

function formatValide(v: string, fmt: string): boolean {
    const motifs: Record<string, RegExp> = {
        'Y-m-d': /^(\d{4})-(\d{2})-(\d{2})$/,
        'Y-m': /^(\d{4})-(\d{2})$/,
        'H:i': /^([01]\d|2[0-3]):([0-5]\d)$/,
    };
    const m = motifs[fmt]?.exec(v);
    if (!m) return false;
    if (fmt === 'Y-m-d') {
        const d = new Date(v + 'T00:00:00Z');
        return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
    }
    if (fmt === 'Y-m') return Number(m[2]) >= 1 && Number(m[2]) <= 12;
    return true;
}

export async function valider(c: Context<Env>, saisie: Saisie, regles: Regles): Promise<Resultat> {
    const locale = c.var.locale;
    const errors: Record<string, string> = {};
    const data: Saisie = {};

    for (const [cleModele, brut] of Object.entries(regles)) {
        const liste = (Array.isArray(brut) ? brut : brut.split('|')).filter(Boolean);
        const noms = liste.map((r) => r.split(':')[0]);
        const typeTaille = noms.includes('array') ? 'array' : noms.includes('integer') || noms.includes('numeric') ? 'numeric' : 'string';

        for (const cle of developper(cleModele, saisie)) {
            const valeur = lire(saisie, cle);
            const attribut = nomChamp(cle, locale);
            const erreur = (regle: string, extra: Record<string, string | number> = {}) => {
                if (!errors[cle]) errors[cle] = remplacer(message(regle, typeTaille, locale), { attribute: attribut, ...extra });
            };

            // Champ vide : seules les règles « required… » s'appliquent
            if (vide(valeur)) {
                for (const r of liste) {
                    const [nom, p = ''] = r.split(/:(.*)/s);
                    const params = p ? p.split(',').map((x) => resoudre(x, cle)) : [];
                    if (nom === 'required') erreur('required');
                    if (nom === 'required_if' && String(lire(saisie, params[0]) ?? '') === params[1])
                        erreur('required_if', { other: nomChamp(params[0], locale), value: params[1] });
                    if (nom === 'required_with' && params.some((x) => !vide(lire(saisie, x))))
                        erreur('required_with', { values: params.map((x) => nomChamp(x, locale)).join(' / ') });
                    if (nom === 'required_without' && params.some((x) => vide(lire(saisie, x))))
                        erreur('required_without', { values: params.map((x) => nomChamp(x, locale)).join(' / ') });
                }
                if (!cleModele.includes('*') && valeur !== undefined) data[cleModele] = null;
                continue;
            }

            for (const r of liste) {
                if (errors[cle]) break;
                const [nom, p = ''] = r.split(/:(.*)/s);
                const params = p ? p.split(',').map((x) => resoudre(x, cle)) : [];
                const texte = String(valeur);
                const num = Number(texte.replace(',', '.'));
                const taille = typeTaille === 'array' ? Object.keys(valeur ?? {}).length : typeTaille === 'numeric' ? num : texte.length;

                switch (nom) {
                    case 'integer':
                        if (!/^-?\d+$/.test(texte)) erreur('integer');
                        break;
                    case 'numeric':
                        if (texte.trim() === '' || isNaN(num)) erreur('numeric');
                        break;
                    case 'string':
                        if (typeof valeur !== 'string') erreur('string');
                        break;
                    case 'boolean':
                        if (!['1', '0', 'true', 'false', 'on', 'off'].includes(texte)) erreur('boolean');
                        break;
                    case 'array':
                        if (typeof valeur !== 'object') erreur('array');
                        break;
                    case 'email':
                        if (!/^[^\s@]+@[^\s@]+$/.test(texte)) erreur('email');
                        break;
                    case 'min':
                        if (taille < Number(params[0])) erreur('min', { min: params[0] });
                        break;
                    case 'max':
                        if (taille > Number(params[0])) erreur('max', { max: params[0] });
                        break;
                    case 'gt':
                        if (!(taille > Number(params[0]))) erreur('gt', { value: params[0] });
                        break;
                    case 'in':
                        if (!params.includes(texte)) erreur('in');
                        break;
                    case 'date_format':
                        if (!formatValide(texte, params[0])) erreur('date_format', { format: params[0] });
                        break;
                    case 'before_or_equal':
                    case 'after_or_equal': {
                        const limite = dateLimite(params[0], saisie);
                        const d = versDate(texte);
                        if (!limite || isNaN(d.getTime())) break;
                        const ok = nom === 'before_or_equal' ? d <= limite.date : d >= limite.date;
                        const libelles: Record<string, Record<Locale, string>> = {
                            today: { fr: "aujourd'hui", ar: 'اليوم' },
                            tomorrow: { fr: 'demain', ar: 'الغد' },
                            yesterday: { fr: 'hier', ar: 'الأمس' },
                        };
                        if (!ok) erreur(nom, { date: libelles[limite.libelle]?.[locale] ?? limite.libelle });
                        break;
                    }
                    case 'exists': {
                        const [table, colonne = 'id'] = params;
                        const ligne = await c.env.DB.prepare(`SELECT 1 FROM ${table} WHERE ${colonne} = ? LIMIT 1`).bind(valeur).first();
                        if (!ligne) erreur('exists');
                        break;
                    }
                    case 'unique': {
                        const [table, colonne = cle, ignore] = params;
                        const sql = `SELECT 1 FROM ${table} WHERE ${colonne} = ?${ignore ? ' AND id <> ?' : ''} LIMIT 1`;
                        const stmt = c.env.DB.prepare(sql);
                        const ligne = await (ignore ? stmt.bind(valeur, Number(ignore)) : stmt.bind(valeur)).first();
                        if (ligne) erreur('unique');
                        break;
                    }
                    case 'distinct': {
                        const generique = cle.replace(/\.\d+(?=\.|$)/g, '.*');
                        const autres = developper(generique, saisie).filter((k) => k !== cle).map((k) => String(lire(saisie, k)));
                        if (autres.includes(texte)) erreur('distinct');
                        break;
                    }
                }
            }
            if (!cleModele.includes('*')) data[cleModele] = valeur;
        }
        // Les tableaux validés (lignes.*.x) sont rendus entiers
        const racine = cleModele.split('.')[0];
        if (cleModele.includes('*') && saisie[racine] !== undefined) data[racine] = saisie[racine];
    }

    return Object.keys(errors).length ? { ok: false, errors } : { ok: true, data };
}

// ---------- Retours ----------

/** Page précédente (en-tête Referer), ou la page de repli. */
export function urlPrecedente(c: Context<Env>, repli = '/'): string {
    const ref = c.req.header('referer');
    if (ref) {
        try {
            const u = new URL(ref);
            if (u.host === new URL(c.req.url).host) return u.pathname + u.search;
        } catch {
            /* ignore */
        }
    }
    return repli;
}

/** Retour à la page précédente avec un message : retour(c, { succes: '…' }) ou { erreur: '…' }. */
export function retour(c: Context<Env>, messages: { succes?: string; erreur?: string } = {}, repli = '/') {
    if (messages.succes) c.var.session.flash('succes', messages.succes);
    if (messages.erreur) c.var.session.flash('erreur', messages.erreur);
    return c.redirect(urlPrecedente(c, repli));
}

/** Redirige vers une adresse avec un message de succès. */
export function rediriger(c: Context<Env>, url: string, succes?: string) {
    if (succes) c.var.session.flash('succes', succes);
    return c.redirect(url);
}

/** Formulaire refusé : retour à la page précédente avec les erreurs et la saisie (sauf mots de passe). */
export function refuser(c: Context<Env>, errors: Record<string, string>, saisie: Saisie, repli = '/') {
    const { password, ...garde } = saisie;
    c.var.session.flash('errors', errors);
    c.var.session.flash('old', garde);
    return c.redirect(urlPrecedente(c, repli));
}

/** Ancienne saisie (après refus) ou valeur par défaut : old(c, 'nom', produit.nom). */
export function old(c: Context<Env>, cle: string, defaut: unknown = ''): any {
    const v = lire(c.var.old, cle);
    return v === undefined ? defaut ?? '' : v ?? '';
}

/** Message d'erreur d'un champ, ou undefined. */
export function erreur(c: Context<Env>, cle: string): string | undefined {
    return c.var.errors[cle];
}
