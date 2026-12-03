/** @jsxImportSource hono/jsx */
// Morceaux communs des pages commandes (équivalents de commandes/_quand et commandes/_statut).
import type { Context } from 'hono';
import type { Env } from '../../types';
import { format } from '../../lib/format';
import { quand } from '../../lib/modeles';

export type Commande = {
    id: number;
    user_id: number | null;
    client: string;
    telephone: string | null;
    date_retrait: string;
    heure_retrait: string | null;
    description: string;
    prix: number;
    statut: string;
    created_at: string;
    updated_at: string;
    /** Total déjà payé (acompte + solde) */
    paye: number;
};

/** Reste à payer (jamais négatif). */
export const reste = (cmd: { prix: number; paye: number }) => Math.max(0, cmd.prix - cmd.paye);

/** Date et heure de retrait : « Aujourd'hui », « Demain », « ⚠ En retard · 01/12 »… (commandes/_quand) */
export function Quand({ c, commande }: { c: Context<Env>; commande: Commande }) {
    const t = c.var.t;
    const q = quand(commande, t, c.var.locale);
    return (
        <>
            {q === t('En retard') ? (
                <span class="badge danger">
                    ⚠ {t('En retard')} · {format(commande.date_retrait, 'd/m')}
                </span>
            ) : q === t("Aujourd'hui") ? (
                <strong>{t("Aujourd'hui")}</strong>
            ) : (
                q
            )}
            {commande.heure_retrait ? (
                <>
                    {' '}
                    <span class="muted">{t('à :heure', { heure: commande.heure_retrait.replaceAll(':', 'h') })}</span>
                </>
            ) : null}
        </>
    );
}

/** Badge de l'état de la commande (commandes/_statut). */
export function Statut({ c, commande }: { c: Context<Env>; commande: { statut: string } }) {
    const t = c.var.t;
    switch (commande.statut) {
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
