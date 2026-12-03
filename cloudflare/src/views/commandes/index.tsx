/** @jsxImportSource hono/jsx */
// Liste des commandes (équivalent de commandes/index.blade.php).
import type { Context } from 'hono';
import type { Env } from '../../types';
import { mru } from '../../lib/format';
import { page } from '../layout';
import { Quand, Statut, reste, type Commande } from './partiels';

export const VUES: Record<string, string> = {
    en_cours: 'À préparer et prêtes',
    retiree: 'Retirées',
    annulee: 'Annulées',
};

/** Comme Str::limit($texte, 80) : coupe et ajoute « ... ». */
function limiter(texte: string, limite: number): string {
    const car = Array.from(texte);
    if (car.length <= limite) return texte;
    return car.slice(0, limite).join('').trimEnd() + '...';
}

export function pageIndex(c: Context<Env>, commandes: Commande[], vue: string, nbEnCours: number) {
    const t = c.var.t;
    const locale = c.var.locale;
    return page(
        c,
        t('Commandes'),
        <>
            <div class="entete">
                <div>
                    <h1>{t('Commandes clients')}</h1>
                    <p>{t('Gâteaux et autres produits sur commande. :nb en cours.', { nb: nbEnCours })}</p>
                </div>
                <a href="/commandes/create" class="btn">
                    + {t('Nouvelle commande')}
                </a>
            </div>

            <div class="onglets">
                {Object.entries(VUES).map(([code, libelle]) => (
                    <a href={`/commandes?vue=${code}`} class={vue === code ? 'onglet actif' : 'onglet'}>
                        {t(libelle)}
                    </a>
                ))}
            </div>

            <div class="card">
                {commandes.length === 0 ? (
                    <p class="muted">{t('Aucune commande ici.')}</p>
                ) : (
                    <table>
                        <thead>
                            <tr>
                                <th>{t('Retrait')}</th>
                                <th>{t('Client')}</th>
                                <th>{t('Commande')}</th>
                                <th class="right">{t('Prix')}</th>
                                <th class="right">{t('Reste à payer')}</th>
                                <th>{t('État')}</th>
                                <th></th>
                            </tr>
                        </thead>
                        <tbody>
                            {commandes.map((commande) => (
                                <tr>
                                    <td class="nowrap">
                                        <Quand c={c} commande={commande} />
                                    </td>
                                    <td>
                                        <strong>{commande.client}</strong>
                                        {commande.telephone ? (
                                            <div class="muted" style="font-size: .85rem;">
                                                {commande.telephone}
                                            </div>
                                        ) : null}
                                    </td>
                                    <td style="max-width: 320px;">{limiter(commande.description, 80)}</td>
                                    <td class="right nowrap">{mru(commande.prix, locale)}</td>
                                    <td class="right nowrap">
                                        {commande.statut === 'annulee' ? (
                                            <span class="muted">—</span>
                                        ) : reste(commande) > 0 ? (
                                            mru(reste(commande), locale)
                                        ) : (
                                            <span class="badge ok">✓ {t('Payé')}</span>
                                        )}
                                    </td>
                                    <td>
                                        <Statut c={c} commande={commande} />
                                    </td>
                                    <td class="right">
                                        <a href={`/commandes/${commande.id}`} class="btn btn-2 btn-sm">
                                            {t('Voir')}
                                        </a>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </div>
        </>,
    );
}
