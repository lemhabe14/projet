import type { Session } from './lib/session';
import type { Locale, Traduire } from './lib/i18n';

export type Utilisateur = { id: number; name: string; email: string };

/** Variables disponibles dans chaque requête : c.var.user, c.var.t, … */
export type Env = {
    Bindings: { DB: D1Database };
    Variables: {
        session: Session;
        user: Utilisateur | null;
        locale: Locale;
        t: Traduire;
        /** Erreurs de validation de la requête précédente : { champ: message } */
        errors: Record<string, string>;
        /** Saisie de la requête précédente (pour réafficher un formulaire refusé) */
        old: Record<string, unknown>;
    };
};
