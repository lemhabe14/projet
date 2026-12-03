// Traductions : la clé est le texte français, l'arabe est dans src/lang/ar.json (même fichier que la version Laravel).
import ar from '../lang/ar.json';

export type Locale = 'fr' | 'ar';
export type Params = Record<string, string | number>;
export type Traduire = (cle: string, params?: Params) => string;

export const LANGUES: Record<Locale, string> = { fr: 'Français', ar: 'العربية' };

const AR = ar as Record<string, string>;

/** Remplace :nom, :Nom et :NOM comme Laravel (les noms les plus longs d'abord). */
export function remplacer(texte: string, params: Params = {}): string {
    const cles = Object.keys(params).sort((a, b) => b.length - a.length);
    for (const k of cles) {
        const v = String(params[k]);
        texte = texte
            .replaceAll(':' + k.toUpperCase(), v.toUpperCase())
            .replaceAll(':' + k.charAt(0).toUpperCase() + k.slice(1), v.charAt(0).toUpperCase() + v.slice(1))
            .replaceAll(':' + k, v);
    }
    return texte;
}

export function traducteur(locale: Locale): Traduire {
    return (cle, params) => remplacer(locale === 'ar' ? (AR[cle] ?? cle) : cle, params);
}

export function estLocale(code: string | undefined): code is Locale {
    return code === 'fr' || code === 'ar';
}
