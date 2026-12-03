// Sessions stockées dans D1 (table sessions), cookie « session » HttpOnly.
// Gère aussi les messages « flash » (succès, erreur, erreurs de formulaire, ancienne saisie).
import { createMiddleware } from 'hono/factory';
import { getCookie } from 'hono/cookie';
import type { Context } from 'hono';
import type { Env, Utilisateur } from '../types';

const COOKIE = 'session';
const DUREE = 2 * 60 * 60; // 2 heures sans activité (comme Laravel)
const DUREE_SOUVENIR = 30 * 24 * 60 * 60; // « Se souvenir de moi » : 30 jours

type Donnees = { _flash?: Record<string, unknown>; _duree?: number; [cle: string]: unknown };

function nouvelId(): string {
    const o = crypto.getRandomValues(new Uint8Array(32));
    return Array.from(o, (b) => b.toString(16).padStart(2, '0')).join('');
}

const secondes = () => Math.floor(Date.now() / 1000);

export class Session {
    id: string | null;
    userId: number | null;
    private data: Donnees;
    private flashPrecedent: Record<string, unknown>;
    private modifiee = false;
    private expireA: number;
    private supprimee = false;
    private ancienId: string | null = null;

    constructor(row: { id: string; user_id: number | null; data: string; expires_at: number } | null) {
        this.id = row?.id ?? null;
        this.userId = row?.user_id ?? null;
        this.data = row ? (JSON.parse(row.data) as Donnees) : {};
        this.expireA = row?.expires_at ?? 0;
        // Les messages flash de la requête précédente sont lus une seule fois
        this.flashPrecedent = this.data._flash ?? {};
        if (this.data._flash) {
            delete this.data._flash;
            this.modifiee = true;
        }
    }

    get<T = unknown>(cle: string): T | undefined {
        return this.data[cle] as T | undefined;
    }

    put(cle: string, valeur: unknown): void {
        this.data[cle] = valeur;
        this.modifiee = true;
    }

    forget(cle: string): void {
        delete this.data[cle];
        this.modifiee = true;
    }

    /** Message pour la prochaine page : flash('succes', '…'), flash('erreur', '…'). */
    flash(cle: string, valeur: unknown): void {
        this.data._flash = { ...(this.data._flash ?? {}), [cle]: valeur };
        this.modifiee = true;
    }

    /** Lit un message flash laissé par la requête précédente. */
    lireFlash<T = unknown>(cle: string): T | undefined {
        return this.flashPrecedent[cle] as T | undefined;
    }

    /** Connexion : nouvel identifiant de session (contre la fixation de session). */
    connecter(userId: number, seSouvenir: boolean): void {
        this.ancienId = this.id;
        this.id = nouvelId();
        this.userId = userId;
        this.data = { _duree: seSouvenir ? DUREE_SOUVENIR : DUREE, ...(this.data._flash ? { _flash: this.data._flash } : {}) };
        this.modifiee = true;
    }

    deconnecter(): void {
        this.supprimee = true;
    }

    /** Enregistre la session en base et pose le cookie si besoin. Appelé après chaque requête. */
    async enregistrer(c: Context<Env>): Promise<void> {
        const db = c.env.DB;
        const https = new URL(c.req.url).protocol === 'https:';
        const poser = (valeur: string, maxAge: number) =>
            c.res.headers.append(
                'Set-Cookie',
                `${COOKIE}=${valeur}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${https ? '; Secure' : ''}`,
            );

        if (this.supprimee) {
            if (this.id) await db.prepare('DELETE FROM sessions WHERE id = ?').bind(this.id).run();
            poser('', 0);
            return;
        }
        if (this.ancienId) await db.prepare('DELETE FROM sessions WHERE id = ?').bind(this.ancienId).run();

        const duree = this.data._duree ?? DUREE;
        const now = secondes();
        // Prolonge la session quand plus de la moitié de sa durée est passée (évite d'écrire à chaque page)
        const prolonger = this.id !== null && this.expireA - now < duree / 2;
        if (!this.modifiee && !prolonger) return;
        if (!this.id) this.id = nouvelId();

        this.expireA = now + duree;
        await db
            .prepare(
                `INSERT INTO sessions (id, user_id, data, expires_at) VALUES (?, ?, ?, ?)
                 ON CONFLICT(id) DO UPDATE SET user_id = excluded.user_id, data = excluded.data, expires_at = excluded.expires_at`,
            )
            .bind(this.id, this.userId, JSON.stringify(this.data), this.expireA)
            .run();
        poser(this.id, duree);

        // Ménage de temps en temps
        if (Math.random() < 0.02) await db.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(now).run();
    }
}

/** Charge la session et l'utilisateur connecté, puis enregistre la session après la réponse. */
export const sessionMiddleware = createMiddleware<Env>(async (c, next) => {
    const id = getCookie(c, COOKIE);
    const row = id
        ? await c.env.DB.prepare('SELECT id, user_id, data, expires_at FROM sessions WHERE id = ? AND expires_at > ?')
              .bind(id, secondes())
              .first<{ id: string; user_id: number | null; data: string; expires_at: number }>()
        : null;
    const session = new Session(row);
    c.set('session', session);

    let user: Utilisateur | null = null;
    if (session.userId) {
        user = await c.env.DB.prepare('SELECT id, name, email FROM users WHERE id = ?').bind(session.userId).first<Utilisateur>();
    }
    c.set('user', user);
    c.set('errors', session.lireFlash<Record<string, string>>('errors') ?? {});
    c.set('old', session.lireFlash<Record<string, unknown>>('old') ?? {});

    await next();
    await session.enregistrer(c);
});

/** Pages réservées aux personnes connectées. */
export const authentifie = createMiddleware<Env>(async (c, next) => {
    if (!c.var.user) {
        const url = new URL(c.req.url);
        // Fichiers (icônes demandées automatiquement par le téléphone, etc.) : pas de redirection
        if (/\.[a-z0-9]{2,5}$/i.test(url.pathname)) return c.notFound();
        // On ne retient que les vraies pages ouvertes par la personne, pour y revenir après la connexion
        const destination = c.req.header('sec-fetch-dest');
        const accepte = c.req.header('accept') ?? '';
        if (c.req.method === 'GET' && (!destination || destination === 'document') && (accepte === '' || accepte.includes('text/html'))) {
            c.var.session.put('url_voulue', url.pathname + url.search);
        }
        return c.redirect('/login');
    }
    await next();
});

/** Pages réservées aux visiteurs non connectés (connexion). */
export const invite = createMiddleware<Env>(async (c, next) => {
    if (c.var.user) return c.redirect('/');
    await next();
});
