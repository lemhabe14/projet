/** @jsxImportSource hono/jsx */
// Point d'entrée du Worker : Hono + D1.
import { Hono } from 'hono';
import { csrf } from 'hono/csrf';
import { methodOverride } from 'hono/method-override';
import { getCookie, setCookie } from 'hono/cookie';
import type { Env } from './types';
import { estLocale, traducteur } from './lib/i18n';
import { authentifie, sessionMiddleware } from './lib/session';
import { refuser, urlPrecedente } from './lib/formulaire';
import { ErreurValidation } from './lib/modeles';
import { HTTPException } from 'hono/http-exception';
import { Layout } from './views/layout';
import { compterVisites } from './lib/visites';

import auth from './routes/auth';
import dashboard from './routes/dashboard';
import caisse from './routes/caisse';
import ventes from './routes/ventes';
import produits from './routes/produits';
import categories from './routes/categories';
import production from './routes/production';
import stock from './routes/stock';
import commandes from './routes/commandes';
import achats from './routes/achats';
import fournisseurs from './routes/fournisseurs';
import depenses from './routes/depenses';

const app = new Hono<Env>();

// Formulaires DELETE / PUT : champ caché _method (doit passer avant tout le reste)
app.use('*', methodOverride({ app }));

// Protection CSRF : refuse les formulaires envoyés depuis un autre site
app.use('*', csrf());

// Langue (cookie « langue », français par défaut)
app.use('*', async (c, next) => {
    const code = getCookie(c, 'langue');
    const locale = estLocale(code) ? code : 'fr';
    c.set('locale', locale);
    c.set('t', traducteur(locale));
    await next();
});

app.get('/langue/:code', (c) => {
    const code = c.req.param('code');
    if (!estLocale(code)) return c.notFound();
    setCookie(c, 'langue', code, { path: '/', maxAge: 365 * 24 * 3600, sameSite: 'Lax' });
    return c.redirect(urlPrecedente(c, '/'));
});

app.use('*', sessionMiddleware);

// Compte les visites (table visits : appareil, système, navigateur)
app.use('*', compterVisites);

app.route('/', auth);

// Tout le reste demande d'être connecté
app.use('*', authentifie);
app.route('/', dashboard);
app.route('/', caisse);
app.route('/', ventes);
app.route('/', produits);
app.route('/', categories);
app.route('/', production);
app.route('/', stock);
app.route('/', commandes);
app.route('/', achats);
app.route('/', fournisseurs);
app.route('/', depenses);

app.notFound((c) => {
    const t = c.var.t;
    // Fichier introuvable, ou erreur avant le chargement de la session : réponse courte
    if (!t || !c.var.session || /\.[a-z0-9]{2,5}$/i.test(new URL(c.req.url).pathname)) return c.text('Page introuvable.', 404);
    return c.html(
        <Layout c={c} titre={t('Page introuvable.')}>
            <div class="card">
                <h1>{t('Page introuvable.')}</h1>
                <p>
                    <a href={c.var.user ? '/' : '/login'}>{c.var.user ? t('Tableau de bord') : t('Se connecter')}</a>
                </p>
            </div>
        </Layout>,
        404,
    );
});

app.onError((err, c) => {
    // Erreur de saisie détectée dans le code métier : retour au formulaire avec le message
    if (err instanceof ErreurValidation) return refuser(c, err.errors, err.saisie);
    // Refus CSRF, etc.
    if (err instanceof HTTPException) return err.getResponse();
    console.error(err);
    return c.text('Erreur interne.', 500);
});

export default app;
