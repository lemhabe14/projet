/** @jsxImportSource hono/jsx */
// Connexion / déconnexion (équivalent de AuthController et auth/login.blade.php).
import { Hono } from 'hono';
import type { Env } from '../types';
import { invite } from '../lib/session';
import { verifier } from '../lib/motdepasse';
import { lireFormulaire, old, refuser, valider } from '../lib/formulaire';
import { Erreur, page } from '../views/layout';

const app = new Hono<Env>();

const ESSAIS_MAX = 5; // par minute, comme throttle:5,1

app.get('/login', invite, (c) => {
    const t = c.var.t;
    return page(
        c,
        t('Connexion'),
        <div class="card">
            <h1>{t('Boulangerie ERP')}</h1>
            <p class="muted" style="margin-top: 0;">
                {t('Connectez-vous pour continuer.')}
            </p>
            <form method="post" action="/login">
                <label for="email">{t('Email')}</label>
                <input id="email" type="email" name="email" value={old(c, 'email')} required autofocus />
                <Erreur c={c} champ="email" />
                <label for="password">{t('Mot de passe')}</label>
                <input id="password" type="password" name="password" required />
                <label style="font-weight: normal;">
                    <input type="checkbox" name="remember" /> {t('Se souvenir de moi')}
                </label>
                <button type="submit" class="btn btn-lg mt">
                    {t('Se connecter')}
                </button>
            </form>
        </div>,
    );
});

app.post('/login', invite, async (c) => {
    const t = c.var.t;
    const db = c.env.DB;
    const saisie = await lireFormulaire(c);
    const v = await valider(c, saisie, { email: 'required|email', password: 'required' });
    if (!v.ok) return refuser(c, v.errors, saisie, '/login');

    const email = String(saisie.email).toLowerCase();
    const cle = `${c.req.header('cf-connecting-ip') ?? 'local'}|${email}`;
    const now = Math.floor(Date.now() / 1000);
    const essai = await db.prepare('SELECT essais, fin FROM tentatives_connexion WHERE cle = ?').bind(cle).first<{ essais: number; fin: number }>();
    if (essai && essai.fin > now && essai.essais >= ESSAIS_MAX) {
        return refuser(c, { email: t('Trop de tentatives. Réessayez dans :secondes secondes.', { secondes: essai.fin - now }) }, saisie, '/login');
    }

    const user = await db.prepare('SELECT id, password FROM users WHERE email = ?').bind(email).first<{ id: number; password: string }>();
    if (!user || !(await verifier(String(saisie.password), user.password))) {
        await db
            .prepare(
                `INSERT INTO tentatives_connexion (cle, essais, fin) VALUES (?, 1, ?)
                 ON CONFLICT(cle) DO UPDATE SET essais = CASE WHEN fin > ? THEN essais + 1 ELSE 1 END,
                                                fin = CASE WHEN fin > ? THEN fin ELSE excluded.fin END`,
            )
            .bind(cle, now + 60, now, now)
            .run();
        return refuser(c, { email: t('Email ou mot de passe incorrect.') }, saisie, '/login');
    }

    await db.prepare('DELETE FROM tentatives_connexion WHERE cle = ?').bind(cle).run();
    const voulue = c.var.session.get<string>('url_voulue');
    c.var.session.connecter(user.id, saisie.remember !== null && saisie.remember !== undefined);
    return c.redirect(voulue && voulue.startsWith('/') ? voulue : '/');
});

app.post('/logout', (c) => {
    c.var.session.deconnecter();
    return c.redirect('/login');
});

export default app;
