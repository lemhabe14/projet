/** @jsxImportSource hono/jsx */
// Détail d'une commande (équivalent de commandes/show.blade.php).
import type { Context } from 'hono';
import type { Env } from '../../types';
import { format, isoFormat, mru } from '../../lib/format';
import { MODES_PAIEMENT, estEnCours, libelleMode } from '../../lib/modeles';
import { js, page } from '../layout';
import { Quand, Statut, reste, type Commande } from './partiels';

export type Paiement = { id: number; total: number; mode_paiement: string; created_at: string };

export function pageDetail(c: Context<Env>, commande: Commande, auteur: string | null, ventes: Paiement[]) {
    const t = c.var.t;
    const locale = c.var.locale;
    const enCours = estEnCours(commande.statut);
    const resteAPayer = reste(commande);
    const premiereErreur = Object.values(c.var.errors)[0];
    const jour = isoFormat(commande.date_retrait, 'dddd D MMMM YYYY', locale);

    return page(
        c,
        t('Commande n° :id', { id: commande.id }),
        <>
            <div class="entete">
                <div>
                    <h1>
                        {t('Commande n° :id', { id: commande.id })} · {commande.client}
                    </h1>
                    <p>
                        <a href="/commandes">{t('← Retour aux commandes')}</a>
                        {' · '}
                        {t('prise le :date', { date: format(commande.created_at, 'd/m/Y') })}
                        {auteur !== null ? ' ' + t('par :nom', { nom: auteur }) : ''}
                    </p>
                </div>
                {enCours ? (
                    <a href={`/commandes/${commande.id}/edit`} class="btn btn-2">
                        {t('Modifier')}
                    </a>
                ) : null}
            </div>

            {premiereErreur ? <div class="flash erreur">{premiereErreur}</div> : null}

            <div class="grille g-4">
                <div class="card tuile">
                    <div class="label">{t('Retrait')}</div>
                    <div class="valeur" style="font-size: 1.3rem;">
                        <Quand c={c} commande={commande} />
                    </div>
                    <div class="detail">{jour.charAt(0).toUpperCase() + jour.slice(1)}</div>
                </div>
                <div class="card tuile">
                    <div class="label">{t('Prix')}</div>
                    <div class="valeur">{mru(commande.prix, locale)}</div>
                    <div class="detail">{t('Payé : :montant', { montant: mru(commande.paye, locale) })}</div>
                </div>
                <div class="card tuile">
                    <div class="label">{t('Reste à payer')}</div>
                    <div class="valeur">{mru(commande.statut === 'annulee' ? 0 : resteAPayer, locale)}</div>
                </div>
                <div class="card tuile">
                    <div class="label">{t('État')}</div>
                    <div class="valeur" style="font-size: 1.1rem;">
                        <Statut c={c} commande={commande} />
                    </div>
                </div>
            </div>

            <div class="grille g-2 mt" style="align-items: start;">
                <div class="card">
                    <h2>{t('Commande')}</h2>
                    <p style="white-space: pre-line; margin-top: 0;">{commande.description}</p>
                    <p class="muted" style="margin-bottom: 0;">
                        {t('Client : :client', { client: commande.client })}
                        {commande.telephone ? (
                            <>
                                {' · '}
                                {t('Tél.')} <a href={`tel:${commande.telephone.replace(/[^0-9+]/g, '')}`}>{commande.telephone}</a>
                            </>
                        ) : null}
                    </p>

                    <h2 class="mt">{t('Paiements')}</h2>
                    {ventes.length === 0 ? (
                        <p class="muted">{t("Aucun paiement pour l'instant.")}</p>
                    ) : (
                        <table>
                            <tbody>
                                {ventes.map((vente) => (
                                    <tr>
                                        <td>{format(vente.created_at, 'd/m/Y H:i')}</td>
                                        <td class="muted">{libelleMode(vente.mode_paiement, t)}</td>
                                        <td class="right nowrap">{mru(vente.total, locale)}</td>
                                        <td class="right">
                                            <a href={`/ventes/${vente.id}`} class="btn btn-2 btn-sm">
                                                {t('Ticket')}
                                            </a>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </div>

                {enCours ? (
                    <div class="card">
                        <h2>{t('Actions')}</h2>

                        {commande.statut === 'a_preparer' ? (
                            <form method="post" action={`/commandes/${commande.id}/prete`}>
                                <button class="btn btn-2">✓ {t('La commande est prête')}</button>
                            </form>
                        ) : null}

                        <form method="post" action={`/commandes/${commande.id}/retrait`} class="mt">
                            <h3 style="margin: 0 0 8px; font-size: 1rem;">{t('Le client vient la chercher')}</h3>
                            {resteAPayer > 0 ? (
                                <>
                                    <p style="margin-top: 0;">
                                        {t('Encaisser le reste :')} <strong>{mru(resteAPayer, locale)}</strong>
                                    </p>
                                    <div class="modes">
                                        {Object.entries(MODES_PAIEMENT).map(([code, libelle]) => (
                                            <label>
                                                <input type="radio" name="mode_paiement" value={code} checked={code === 'especes'} />{' '}
                                                <span>{t(libelle)}</span>
                                            </label>
                                        ))}
                                    </div>
                                </>
                            ) : (
                                <p class="muted" style="margin-top: 0;">
                                    {t('Tout est déjà payé.')}
                                </p>
                            )}
                            <button class="btn mt">{resteAPayer > 0 ? t('Encaisser et marquer retirée') : t('Marquer retirée')}</button>
                        </form>

                        <form
                            method="post"
                            action={`/commandes/${commande.id}/annuler`}
                            class="mt"
                            onsubmit={`return confirm(${js(t('Annuler la commande n° :id de :client ?', { id: commande.id, client: commande.client }))})`}
                        >
                            <button class="btn btn-danger btn-sm">{t('Annuler la commande')}</button>
                        </form>
                    </div>
                ) : null}
            </div>
        </>,
    );
}
