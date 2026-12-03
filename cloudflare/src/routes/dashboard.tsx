/** @jsxImportSource hono/jsx */
// Tableau de bord (équivalent de DashboardController et dashboard.blade.php).
import { Hono } from 'hono';
import { raw } from 'hono/html';
import type { Env } from '../types';
import type { Traduire, Locale } from '../lib/i18n';
import { ajouterJours, aujourdhui, format, isoFormat, mru, qte } from '../lib/format';
import { etatMatiere, libelleMode, MODES_PAIEMENT, quand, SQL_EN_ALERTE } from '../lib/modeles';
import { page } from '../views/layout';

const app = new Hono<Env>();

// ---------- Petits utilitaires d'affichage ----------

const ucfirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** round($x, 1) de PHP, affiché comme PHP (100, 33.3). */
const arrondi1 = (x: number) => String(Math.round(x * 10) / 10);

/** round() de PHP : moitié loin de zéro. */
const arrondiPhp = (x: number) => Math.sign(x) * Math.round(Math.abs(x));

const echapper = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** Texte traduit dont certains paramètres sont des liens (équivalent de {!! __('… :lien …', [...]) !!}). */
function texteAvecLiens(t: Traduire, cle: string, liens: Record<string, { href: string; texte: string }>) {
    const marques: Record<string, string> = {};
    Object.keys(liens).forEach((k, i) => (marques[k] = `\u0000${i}\u0000`));
    let html = echapper(t(cle, marques));
    Object.entries(liens).forEach(([k, l], i) => {
        html = html.replace(`\u0000${i}\u0000`, `<a href="${echapper(l.href)}">${echapper(l.texte)}</a>`);
    });
    return raw(html);
}

/** Str::limit($texte, $max) de Laravel. */
function limiter(texte: string, max: number): string {
    const car = Array.from(texte);
    if (car.length <= max) return texte;
    return car.slice(0, max).join('').trimEnd() + '...';
}

type Commande = {
    id: number;
    client: string;
    telephone: string | null;
    date_retrait: string;
    heure_retrait: string | null;
    description: string;
    prix: number;
    statut: string;
    paye: number;
};

/** commandes/_quand.blade.php */
function Quand({ cmd, t, locale }: { cmd: Commande; t: Traduire; locale: Locale }) {
    const q = quand(cmd, t, locale);
    return (
        <>
            {q === t('En retard') ? (
                <span class="badge danger">
                    ⚠ {t('En retard')} · {format(cmd.date_retrait, 'd/m')}
                </span>
            ) : q === t("Aujourd'hui") ? (
                <strong>{t("Aujourd'hui")}</strong>
            ) : (
                q
            )}
            {cmd.heure_retrait ? (
                <>
                    {' '}
                    <span class="muted">{t('à :heure', { heure: cmd.heure_retrait.replaceAll(':', 'h') })}</span>
                </>
            ) : null}
        </>
    );
}

/** commandes/_statut.blade.php */
function Statut({ statut, t }: { statut: string; t: Traduire }) {
    switch (statut) {
        case 'a_preparer':
            return <span class="badge alerte">● {t('À préparer')}</span>;
        case 'prete':
            return <span class="badge ok">✓ {t('Prête')}</span>;
        case 'retiree':
            return <span class="badge">✓ {t('Retirée')}</span>;
        default:
            return <span class="badge danger">✕ {t('Annulée')}</span>;
    }
}

// ---------- Page ----------

app.get('/', async (c) => {
    const t = c.var.t;
    const locale = c.var.locale;
    const db = c.env.DB;

    const auj = aujourdhui();
    const hier = aujourdhui(-1);
    const demain = aujourdhui(1);
    const debutSemaine = ajouterJours(auj, -((new Date(auj + 'T00:00:00Z').getUTCDay() + 6) % 7)); // lundi
    const debutMois = auj.slice(0, 7) + '-01';
    const debut7 = ajouterJours(auj, -6);
    const h = (d: string) => `${d} 00:00:00`;

    const [
        ventesJour,
        caHierR,
        ventes7,
        meilleures,
        productionJour,
        pertesMois,
        alertesStock,
        dettes,
        commandes,
        caMoisR,
        achatsMoisR,
        depensesMoisR,
        caSemaineR,
        dernieres,
        nbProduitsR,
    ] = await db.batch<any>([
        db.prepare('SELECT total, mode_paiement FROM ventes WHERE created_at >= ?').bind(h(auj)),
        db.prepare('SELECT COALESCE(SUM(total), 0) AS s FROM ventes WHERE created_at BETWEEN ? AND ?').bind(h(hier), h(auj)),
        db
            .prepare(
                'SELECT substr(created_at, 1, 10) AS jour, COALESCE(SUM(total), 0) AS total, COUNT(*) AS nombre FROM ventes WHERE created_at >= ? GROUP BY jour',
            )
            .bind(h(debut7)),
        db
            .prepare(
                `SELECT vente_lignes.nom, SUM(vente_lignes.quantite) AS quantite, SUM(vente_lignes.total) AS montant
                 FROM vente_lignes JOIN ventes ON ventes.id = vente_lignes.vente_id
                 WHERE ventes.created_at >= ? AND vente_lignes.produit_id IS NOT NULL
                 GROUP BY vente_lignes.nom ORDER BY quantite DESC LIMIT 5`,
            )
            .bind(h(debutMois)),
        db.prepare('SELECT quantite_produite, invendus, pertes, prix_unitaire FROM productions WHERE date = ?').bind(auj),
        db
            .prepare(
                `SELECT nom, SUM(pertes) AS quantite, SUM(pertes * prix_unitaire) AS valeur FROM productions
                 WHERE date >= ? AND date <= ? AND pertes > 0
                 GROUP BY nom ORDER BY valeur DESC, MIN(id)`,
            )
            .bind(debutMois, auj),
        db.prepare(`SELECT id, nom, unite, stock, seuil_alerte FROM matieres WHERE ${SQL_EN_ALERTE} ORDER BY stock`),
        db.prepare(
            `SELECT * FROM (
                SELECT f.id, f.nom, f.telephone,
                    (SELECT COALESCE(SUM(a.total), 0) FROM achats a WHERE a.fournisseur_id = f.id)
                    - (SELECT COALESCE(SUM(p.montant), 0) FROM paiements_achat p JOIN achats a ON a.id = p.achat_id WHERE a.fournisseur_id = f.id) AS reste
                FROM fournisseurs f
             ) WHERE reste > 0 ORDER BY reste DESC, id`,
        ),
        db
            .prepare(
                `SELECT commandes.*, (SELECT COALESCE(SUM(total), 0) FROM ventes WHERE ventes.commande_id = commandes.id) AS paye
                 FROM commandes WHERE statut IN ('a_preparer', 'prete') AND date_retrait <= ?
                 ORDER BY date_retrait, heure_retrait`,
            )
            .bind(demain),
        db.prepare('SELECT COALESCE(SUM(total), 0) AS s FROM ventes WHERE created_at >= ?').bind(h(debutMois)),
        db.prepare('SELECT COALESCE(SUM(total), 0) AS s, COUNT(*) AS n FROM achats WHERE date >= ?').bind(debutMois),
        db.prepare('SELECT COALESCE(SUM(montant), 0) AS s FROM depenses WHERE date >= ?').bind(debutMois),
        db.prepare('SELECT COALESCE(SUM(total), 0) AS s FROM ventes WHERE created_at >= ?').bind(h(debutSemaine)),
        db.prepare(
            `SELECT ventes.*, (SELECT SUM(quantite) FROM vente_lignes WHERE vente_lignes.vente_id = ventes.id) AS lignes_sum_quantite
             FROM ventes ORDER BY created_at DESC, id DESC LIMIT 5`,
        ),
        db.prepare('SELECT COUNT(*) AS n FROM produits WHERE actif = 1'),
    ]);

    // Chiffres du jour
    const vj = ventesJour.results as { total: number; mode_paiement: string }[];
    const caJour = vj.reduce((s, v) => s + v.total, 0);
    const nbJour = vj.length;
    const caHier = Number(caHierR.results[0].s);
    const panierMoyen = nbJour ? Math.floor(caJour / nbJour) : 0;

    // 7 derniers jours
    const parJour = new Map<string, { total: number; nombre: number }>();
    for (const r of ventes7.results) parJour.set(r.jour, { total: Number(r.total), nombre: Number(r.nombre) });
    const jours: { court: string; long: string; total: number; nombre: number }[] = [];
    for (let d = debut7; d <= auj; d = ajouterJours(d, 1)) {
        const lot = parJour.get(d) ?? { total: 0, nombre: 0 };
        jours.push({
            court: d === auj ? t('Auj.') : isoFormat(d, 'ddd D', locale),
            long: isoFormat(d, 'dddd D MMMM', locale),
            total: lot.total,
            nombre: lot.nombre,
        });
    }
    const maxJour = Math.max(...jours.map((j) => j.total)) || 1;
    const somme7 = jours.reduce((s, j) => s + j.total, 0);

    // Paiements du jour par mode
    const paiements: { libelle: string; total: number; nombre: number }[] = [];
    for (const code of Object.keys(MODES_PAIEMENT)) {
        const lot = vj.filter((v) => v.mode_paiement === code);
        if (lot.length) paiements.push({ libelle: libelleMode(code, t), total: lot.reduce((s, v) => s + v.total, 0), nombre: lot.length });
    }

    // Production du jour et pertes du mois
    const pj = productionJour.results as { quantite_produite: number; invendus: number | null; pertes: number | null; prix_unitaire: number }[];
    const production = {
        saisie: pj.length > 0,
        produite: pj.reduce((s, p) => s + (p.quantite_produite ?? 0), 0),
        invendus: pj.reduce((s, p) => s + (p.invendus ?? 0), 0),
        pertes: pj.reduce((s, p) => s + (p.pertes ?? 0) * p.prix_unitaire, 0),
    };
    const pertes = pertesMois.results as { nom: string; quantite: number; valeur: number }[];
    const totalPertesMois = pertes.reduce((s, p) => s + Number(p.valeur), 0);

    const alertes = alertesStock.results as { id: number; nom: string; unite: string; stock: number; seuil_alerte: number | null }[];
    const listeDettes = dettes.results as { id: number; nom: string; telephone: string | null; reste: number }[];
    const totalDettes = listeDettes.reduce((s, d) => s + Number(d.reste), 0);
    const cmds = commandes.results as Commande[];

    const caMois = Number(caMoisR.results[0].s);
    const achatsMois = Number(achatsMoisR.results[0].s);
    const nbAchatsMois = Number(achatsMoisR.results[0].n);
    const depensesMois = Number(depensesMoisR.results[0].s);
    const benefice = caMois - achatsMois - depensesMois;
    const caSemaine = Number(caSemaineR.results[0].s);
    const nbProduits = Number(nbProduitsR.results[0].n);
    const mois = isoFormat(auj, 'MMMM YYYY', locale);
    const best = meilleures.results as { nom: string; quantite: number; montant: number }[];
    const derniereVentes = dernieres.results as { id: number; created_at: string; total: number; mode_paiement: string; lignes_sum_quantite: number | null }[];

    const maxQte = Math.max(1, ...best.map((p) => Number(p.quantite)));
    const maxPaiement = Math.max(1, ...paiements.map((p) => p.total));
    const maxPerte = Math.max(1, ...pertes.map((p) => Number(p.valeur)));

    let ecart = 0;
    if (caHier > 0) ecart = arrondiPhp(((caJour - caHier) * 100) / caHier);

    return page(
        c,
        t('Tableau de bord'),
        <>
            <div class="entete">
                <div>
                    <h1>{t('Tableau de bord')}</h1>
                    <p>
                        {ucfirst(isoFormat(auj, 'dddd D MMMM YYYY', locale))} · {t('Bonjour :nom', { nom: c.var.user!.name })}
                    </p>
                </div>
                <a href="/caisse" class="btn">
                    + {t('Nouvelle vente')}
                </a>
            </div>

            {nbProduits === 0 && (
                <div class="flash">
                    {texteAvecLiens(t, 'Pour commencer, :produits avec leurs prix, puis faites vos ventes depuis la :caisse.', {
                        produits: { href: '/produits/create', texte: t('ajoutez vos produits') },
                        caisse: { href: '/caisse', texte: t('caisse') },
                    })}
                </div>
            )}

            {alertes.length > 0 && (
                <div class="flash alerte" role="alert">
                    <strong>⚠ {t('Stock bas :')}</strong>{' '}
                    {alertes.map((m, i) => (
                        <>
                            <a href={`/stock/${m.id}`}>{m.nom}</a> (
                            {etatMatiere(m) === 'epuise' ? t('épuisé') : t(':qte :unite restant', { qte: qte(m.stock, locale), unite: m.unite })})
                            {i < alertes.length - 1 ? ',' : ''}{' '}
                        </>
                    ))}
                    — <a href="/stock">{t('voir le stock')}</a>
                </div>
            )}

            {/* Chiffres clés */}
            <div class="grille g-4">
                <div class="card tuile">
                    <div class="label">{t("Chiffre d'affaires aujourd'hui")}</div>
                    <div class="valeur">{mru(caJour, locale)}</div>
                    <div class="detail">
                        {caHier > 0 ? (
                            <>
                                <span style={`color: ${ecart >= 0 ? 'var(--vert)' : 'var(--rouge)'}`}>
                                    {ecart >= 0 ? '▲ +' : '▼ '}
                                    {ecart} %
                                </span>{' '}
                                {t('par rapport à hier')}
                            </>
                        ) : (
                            t('Hier : :montant', { montant: mru(caHier, locale) })
                        )}
                    </div>
                </div>
                <div class="card tuile">
                    <div class="label">{t("Ventes aujourd'hui")}</div>
                    <div class="valeur">{nbJour}</div>
                    <div class="detail">{t('Panier moyen : :montant', { montant: mru(panierMoyen, locale) })}</div>
                </div>
                <div class="card tuile">
                    <div class="label">{t('Cette semaine')}</div>
                    <div class="valeur">{mru(caSemaine, locale)}</div>
                    <div class="detail">{t('Depuis lundi')}</div>
                </div>
                <div class="card tuile">
                    <div class="label">{t('Ce mois')}</div>
                    <div class="valeur">{mru(caMois, locale)}</div>
                    <div class="detail">{ucfirst(mois)}</div>
                </div>
            </div>

            {/* Commandes à retirer */}
            <div class="card mt">
                <div class="entete" style="margin-bottom: 8px;">
                    <h2 style="margin: 0;">{t("Commandes à retirer aujourd'hui et demain")}</h2>
                    <a href="/commandes/create" class="btn btn-2 btn-sm">
                        + {t('Nouvelle commande')}
                    </a>
                </div>
                {cmds.length === 0 ? (
                    <p class="muted" style="margin: 0;">
                        {t("Aucune commande à retirer d'ici demain.")}
                    </p>
                ) : (
                    <table>
                        <tbody>
                            {cmds.map((cmd) => {
                                const reste = Math.max(0, cmd.prix - Number(cmd.paye));
                                return (
                                    <tr>
                                        <td class="nowrap">
                                            <Quand cmd={cmd} t={t} locale={locale} />
                                        </td>
                                        <td>
                                            <strong>{cmd.client}</strong> <span class="muted">{cmd.telephone}</span>
                                        </td>
                                        <td>{limiter(cmd.description, 60)}</td>
                                        <td class="right nowrap">
                                            {reste > 0 ? t('Reste :montant', { montant: mru(reste, locale) }) : t('✓ Payé')}
                                        </td>
                                        <td>
                                            <Statut statut={cmd.statut} t={t} />
                                        </td>
                                        <td class="right">
                                            <a href={`/commandes/${cmd.id}`} class="btn btn-2 btn-sm">
                                                {t('Voir')}
                                            </a>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                )}
            </div>

            <div class="grille g-2 mt">
                {/* Bénéfice simple du mois */}
                <div class="card">
                    <h2>{t('Bénéfice simple de :mois', { mois })}</h2>
                    <table>
                        <tbody>
                            <tr>
                                <td>{t('Ventes')}</td>
                                <td class="right nowrap">{mru(caMois, locale)}</td>
                            </tr>
                            <tr>
                                <td>
                                    − {t('Achats')}{' '}
                                    <span class="muted">
                                        ({nbAchatsMois}) · <a href="/achats">{t('voir')}</a>
                                    </span>
                                </td>
                                <td class="right nowrap">− {mru(achatsMois, locale)}</td>
                            </tr>
                            <tr>
                                <td>
                                    − {t('Dépenses')}{' '}
                                    <span class="muted">
                                        · <a href="/depenses">{t('voir')}</a>
                                    </span>
                                </td>
                                <td class="right nowrap">− {mru(depensesMois, locale)}</td>
                            </tr>
                            <tr style="border-top: 2px solid var(--texte);">
                                <td>
                                    <strong>{benefice >= 0 ? t('Bénéfice') : t('Perte')}</strong>
                                </td>
                                <td
                                    class="right nowrap"
                                    style={`font-size: 1.3rem; color: ${benefice >= 0 ? 'var(--vert)' : 'var(--rouge)'};`}
                                >
                                    <strong>
                                        {benefice >= 0 ? '▲' : '▼ −'} {mru(Math.abs(benefice), locale)}
                                    </strong>
                                </td>
                            </tr>
                        </tbody>
                    </table>
                    <p class="muted" style="font-size: .85rem; margin-bottom: 0;">
                        {t('Calcul simple : ventes encaissées moins achats et dépenses du mois (même non payés).')}
                    </p>
                </div>

                {/* Dettes fournisseurs */}
                <div class="card">
                    <h2>{t('À payer aux fournisseurs : :montant', { montant: mru(totalDettes, locale) })}</h2>
                    {listeDettes.length === 0 ? (
                        <p class="muted">{t('Aucune dette : tous les achats sont payés.')}</p>
                    ) : (
                        <table>
                            <tbody>
                                {listeDettes.slice(0, 5).map((d) => (
                                    <tr>
                                        <td>
                                            <a href={`/achats?fournisseur=${d.id}&non_payes=1`}>{d.nom}</a>
                                        </td>
                                        <td class="muted nowrap">{d.telephone}</td>
                                        <td class="right nowrap">
                                            <strong>{mru(d.reste, locale)}</strong>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </div>
            </div>

            <div class="grille g-2 mt">
                {/* Chiffre d'affaires des 7 derniers jours */}
                <div class="card">
                    <h2>{t("Chiffre d'affaires des 7 derniers jours")}</h2>
                    {somme7 === 0 ? (
                        <p class="muted">{t('Aucune vente ces 7 derniers jours. Le graphique apparaîtra dès la première vente.')}</p>
                    ) : (
                        <>
                            <div class="max-label">{t('Jour le plus haut : :montant', { montant: mru(maxJour > 1 ? maxJour : 0, locale) })}</div>
                            <div class="colonnes" role="list" aria-label={t("Chiffre d'affaires par jour")}>
                                {jours.map((jour) => (
                                    <div
                                        class="colonne"
                                        role="listitem"
                                        tabindex={0}
                                        aria-label={t(':jour : :montant, :nombre vente(s)', {
                                            jour: jour.long,
                                            montant: mru(jour.total, locale),
                                            nombre: jour.nombre,
                                        })}
                                    >
                                        <div class="barre" style={`height: ${arrondi1((jour.total * 100) / maxJour)}%`}></div>
                                        <div class="bulle">
                                            <strong>{ucfirst(jour.long)}</strong>
                                            <br />
                                            {mru(jour.total, locale)} · {t(':nombre vente(s)', { nombre: jour.nombre })}
                                        </div>
                                    </div>
                                ))}
                            </div>
                            <div class="jours" aria-hidden="true">
                                {jours.map((jour, i) => (
                                    <div style={i === jours.length - 1 ? 'font-weight: 600; color: var(--texte);' : undefined}>{jour.court}</div>
                                ))}
                            </div>
                            <details class="tableau">
                                <summary>{t('Voir le tableau')}</summary>
                                <table class="mt">
                                    <thead>
                                        <tr>
                                            <th>{t('Jour')}</th>
                                            <th class="right">{t('Ventes')}</th>
                                            <th class="right">{t("Chiffre d'affaires")}</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {jours.map((jour) => (
                                            <tr>
                                                <td>{ucfirst(jour.long)}</td>
                                                <td class="right">{jour.nombre}</td>
                                                <td class="right nowrap">{mru(jour.total, locale)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </details>
                        </>
                    )}
                </div>

                {/* Meilleures ventes du mois */}
                <div class="card">
                    <h2>{t('Meilleures ventes du mois')}</h2>
                    {best.length === 0 ? (
                        <p class="muted">{t('Pas encore de ventes ce mois-ci.')}</p>
                    ) : (
                        <ul class="hbarres">
                            {best.map((produit) => (
                                <li
                                    title={t(':nom : :quantite vendu(s), :montant', {
                                        nom: produit.nom,
                                        quantite: produit.quantite,
                                        montant: mru(produit.montant, locale),
                                    })}
                                >
                                    <span class="nom">{produit.nom}</span>
                                    <span class="piste">
                                        <span class="barre" style={`width: ${arrondi1(((produit.quantite * 100) / maxQte) * 0.75)}%`}></span>
                                        <span class="val">
                                            {produit.quantite} · {mru(produit.montant, locale)}
                                        </span>
                                    </span>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            </div>

            <div class="grille g-2 mt">
                {/* Encaissements du jour par mode de paiement */}
                <div class="card">
                    <h2>{t("Encaissements d'aujourd'hui par mode de paiement")}</h2>
                    {paiements.length === 0 ? (
                        <p class="muted">{t("Aucune vente aujourd'hui.")}</p>
                    ) : (
                        <ul class="hbarres">
                            {paiements.map((p) => (
                                <li
                                    title={t(':mode : :montant, :nombre vente(s)', {
                                        mode: p.libelle,
                                        montant: mru(p.total, locale),
                                        nombre: p.nombre,
                                    })}
                                >
                                    <span class="nom">{p.libelle}</span>
                                    <span class="piste">
                                        <span class="barre" style={`width: ${arrondi1(((p.total * 100) / maxPaiement) * 0.6)}%`}></span>
                                        <span class="val">
                                            {mru(p.total, locale)} · {t(':nombre vente(s)', { nombre: p.nombre })}
                                        </span>
                                    </span>
                                </li>
                            ))}
                        </ul>
                    )}
                    <p class="mt" style="margin-bottom: 0;">
                        <a href="/ventes">{t('Voir la clôture de caisse →')}</a>
                    </p>
                </div>

                {/* Dernières ventes */}
                <div class="card">
                    <h2>{t('Dernières ventes')}</h2>
                    {derniereVentes.length === 0 ? (
                        <p class="muted">{t('Aucune vente enregistrée.')}</p>
                    ) : (
                        <table>
                            <tbody>
                                {derniereVentes.map((vente) => (
                                    <tr>
                                        <td class="nowrap">
                                            <a href={`/ventes/${vente.id}`}>{t('N° :id', { id: vente.id })}</a>
                                        </td>
                                        <td class="muted">
                                            {vente.created_at.slice(0, 10) === auj ? format(vente.created_at, 'H:i') : format(vente.created_at, 'd/m H:i')}
                                        </td>
                                        <td class="muted">
                                            {t(':nombre article(s)', { nombre: Number(vente.lignes_sum_quantite ?? 0) })} · {libelleMode(vente.mode_paiement, t)}
                                        </td>
                                        <td class="right nowrap">
                                            <strong>{mru(vente.total, locale)}</strong>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </div>
            </div>

            <div class="grille g-2 mt">
                {/* Production d'aujourd'hui */}
                <div class="card">
                    <h2>{t("Production d'aujourd'hui")}</h2>
                    {!production.saisie ? (
                        <>
                            <p class="muted">{t("La production du jour n'est pas encore saisie.")}</p>
                            <a href="/production" class="btn btn-2 btn-sm">
                                {t('Saisir la production')}
                            </a>
                        </>
                    ) : (
                        <>
                            <table>
                                <tbody>
                                    <tr>
                                        <td>{t('Pièces produites')}</td>
                                        <td class="right">
                                            <strong>{production.produite}</strong>
                                        </td>
                                    </tr>
                                    <tr>
                                        <td>{t('Invendus en fin de journée')}</td>
                                        <td class="right">
                                            <strong>{production.invendus}</strong>
                                        </td>
                                    </tr>
                                    <tr>
                                        <td>{t('Pertes (jetés ou abîmés)')}</td>
                                        <td class="right nowrap">
                                            <strong>{mru(production.pertes, locale)}</strong>
                                        </td>
                                    </tr>
                                </tbody>
                            </table>
                            <p class="mt" style="margin-bottom: 0;">
                                <a href="/production">{t('Voir la production du jour →')}</a>
                            </p>
                        </>
                    )}
                </div>

                {/* Pertes du mois */}
                <div class="card">
                    <h2>{t('Pertes du mois : :montant', { montant: mru(totalPertesMois, locale) })}</h2>
                    {pertes.length === 0 ? (
                        <p class="muted">{t('Aucune perte saisie ce mois-ci.')}</p>
                    ) : (
                        <ul class="hbarres">
                            {pertes.slice(0, 5).map((perte) => (
                                <li
                                    title={t(':nom : :quantite pièce(s), :montant', {
                                        nom: perte.nom,
                                        quantite: perte.quantite,
                                        montant: mru(perte.valeur, locale),
                                    })}
                                >
                                    <span class="nom">{perte.nom}</span>
                                    <span class="piste">
                                        <span class="barre" style={`width: ${arrondi1(((perte.valeur * 100) / maxPerte) * 0.6)}%`}></span>
                                        <span class="val">
                                            {mru(perte.valeur, locale)} · {t(':nombre pièce(s)', { nombre: perte.quantite })}
                                        </span>
                                    </span>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            </div>
        </>,
    );
});

export default app;
