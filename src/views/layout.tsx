/** @jsxImportSource hono/jsx */
// Mise en page commune.
import type { Context } from 'hono';
import type { Child } from 'hono/jsx';
import { raw } from 'hono/html';
import type { Env } from '../types';
import { LANGUES, type Locale } from '../lib/i18n';
import { erreur } from '../lib/formulaire';

/** Onglets en haut de la page : [adresse, libellé, préfixes qui rendent l'onglet actif] */
const ONGLETS: [string, string, string[]][] = [
    ['/caisse', 'Caisse', ['/caisse']],
    ['/produits', 'Produits', ['/produits', '/categories']],
    ['/stock', 'Stock', ['/stock']],
    ['/ventes', 'Ventes', ['/ventes']],
    ['/achats', 'Achats', ['/achats', '/fournisseurs']],
    ['/depenses', 'Dépenses', ['/depenses']],
];

export function Langues({ c }: { c: Context<Env> }) {
    const codes = Object.keys(LANGUES) as Locale[];
    return (
        <div class="langues no-print" role="group" aria-label={c.var.t('Langue')}>
            {codes.map((code, i) => (
                <>
                    {c.var.locale === code ? (
                        <strong lang={code}>{LANGUES[code]}</strong>
                    ) : (
                        <a href={`/langue/${code}`} lang={code}>
                            {LANGUES[code]}
                        </a>
                    )}
                    {i < codes.length - 1 ? ' · ' : ''}
                </>
            ))}
        </div>
    );
}

/**
 * Sur téléphone, les listes s'affichent ligne par ligne (une petite carte par ligne) :
 * chaque cellule reçoit le titre de sa colonne (data-label), affiché par le CSS (table.empilable).
 * Les lignes d'un achat et le ticket gardent leur forme.
 */
const SCRIPT_TABLEAUX = `(function () {
    document.querySelectorAll('main table').forEach(function (table) {
        if (table.closest('.ticket') || table.classList.contains('lignes-achat')) return;
        if (!table.tHead || !table.tHead.rows.length) {
            // Sans titres : seuls les tableaux larges (4 colonnes ou plus) passent ligne par ligne
            if (table.id !== 'panier-table' && table.rows.length && table.rows[0].cells.length > 3) table.classList.add('empilable', 'sans-titres');
            return;
        }
        var titres = Array.prototype.slice.call(table.tHead.rows[0].cells);
        // Les tableaux de saisie gardent leurs colonnes : ils reçoivent seulement les titres
        if (!table.classList.contains('saisie')) table.classList.add('empilable');
        var lignes = [];
        Array.prototype.forEach.call(table.tBodies, function (corps) { lignes = lignes.concat(Array.prototype.slice.call(corps.rows)); });
        if (table.tFoot) lignes = lignes.concat(Array.prototype.slice.call(table.tFoot.rows));
        lignes.forEach(function (ligne) {
            var colonne = 0;
            Array.prototype.forEach.call(ligne.cells, function (cellule) {
                var titre = titres[colonne];
                if (titre && cellule.colSpan === 1 && !cellule.hasAttribute('data-label')) cellule.setAttribute('data-label', titre.textContent.trim());
                colonne += cellule.colSpan;
            });
        });
    });
})();`;

type Props = {
    c: Context<Env>;
    /** Titre de l'onglet (déjà traduit) */
    titre?: string;
    children: Child;
    /** JavaScript de la page (équivalent de @push('scripts')) */
    script?: string;
};

export function Layout({ c, titre, children, script }: Props) {
    const t = c.var.t;
    const locale = c.var.locale;
    const user = c.var.user;
    const chemin = new URL(c.req.url).pathname;
    const succes = c.var.session.lireFlash<string>('succes');
    const echec = c.var.session.lireFlash<string>('erreur');
    const actif = (prefixes: string[]) => prefixes.some((p) => chemin === p || chemin.startsWith(p + '/'));

    return (
        <>
            {raw('<!DOCTYPE html>')}
            <html lang={locale} dir={locale === 'ar' ? 'rtl' : 'ltr'}>
                <head>
                    <meta charset="utf-8" />
                    <meta name="viewport" content="width=device-width, initial-scale=1" />
                    <title>{`${titre ?? t('Accueil')} · ${t('Boulangerie Aacloud')}`}</title>
                    <link rel="stylesheet" href="/css/app.css" />
                </head>
                <body>
                    {user ? (
                        <div class="app">
                            <header class="entete-app">
                                <div class="barre-haut">
                                    <a class="logo" href="/caisse">
                                        {t('Boulangerie Aacloud')}
                                    </a>
                                    <div class="compte">
                                        <Langues c={c} />
                                        <form method="post" action="/logout">
                                            {user.name} · <button type="submit">{t('Déconnexion')}</button>
                                        </form>
                                    </div>
                                </div>
                                <nav class="onglets" aria-label={t('Menu')}>
                                    {ONGLETS.map(([adresse, libelle, prefixes]) => (
                                        <a href={adresse} class={actif(prefixes) ? 'actif' : undefined} aria-current={actif(prefixes) ? 'page' : undefined}>
                                            {t(libelle)}
                                        </a>
                                    ))}
                                </nav>
                            </header>
                            <main class="contenu">
                                {succes && <div class="flash no-print">{succes}</div>}
                                {echec && <div class="flash erreur no-print">{echec}</div>}
                                {children}
                            </main>
                        </div>
                    ) : (
                        <main class="invite">
                            <div class="langues-invite">
                                <Langues c={c} />
                            </div>
                            {children}
                        </main>
                    )}
                    {user && <script dangerouslySetInnerHTML={{ __html: SCRIPT_TABLEAUX }} />}
                    {script && <script dangerouslySetInnerHTML={{ __html: script }} />}
                </body>
            </html>
        </>
    );
}

/** Affiche le message d'erreur d'un champ (équivalent de @error('champ')). */
export function Erreur({ c, champ }: { c: Context<Env>; champ: string }) {
    const m = erreur(c, champ);
    return m ? <div class="error">{m}</div> : null;
}

/** Champ caché pour les formulaires DELETE / PUT (équivalent de @method('DELETE')). */
export function Methode({ m }: { m: 'DELETE' | 'PUT' | 'PATCH' }) {
    return <input type="hidden" name="_method" value={m} />;
}

/** Rend une page complète. Exemple : return page(c, t('Ventes'), <div>…</div>). */
export function page(c: Context<Env>, titre: string, contenu: Child, script?: string) {
    return c.html(
        <Layout c={c} titre={titre} script={script}>
            {contenu}
        </Layout>,
    );
}

/** Valeur JavaScript sûre dans un <script> (équivalent de @js()). */
export function js(valeur: unknown): string {
    const barre = String.fromCharCode(92); // « \ »
    const echapper = [60, 62, 0x2028, 0x2029]; // < > et les fins de ligne Unicode
    return Array.from(JSON.stringify(valeur ?? null), (ch) =>
        echapper.includes(ch.charCodeAt(0)) ? barre + 'u' + ch.charCodeAt(0).toString(16).padStart(4, '0') : ch,
    ).join('');
}
