/** @jsxImportSource hono/jsx */
// Nouvelle commande / modification (équivalent de commandes/form.blade.php).
import type { Context } from 'hono';
import type { Env } from '../../types';
import { aujourdhui, mru } from '../../lib/format';
import { old } from '../../lib/formulaire';
import { MODES_PAIEMENT } from '../../lib/modeles';
import { Methode, page } from '../layout';
import type { Commande } from './partiels';

/** commande : null pour une nouvelle commande. */
export function pageFormulaire(c: Context<Env>, commande: Commande | null) {
    const t = c.var.t;
    const locale = c.var.locale;
    const existe = commande !== null;
    const premiereErreur = Object.values(c.var.errors)[0];

    return page(
        c,
        existe ? t('Modifier la commande') : t('Nouvelle commande'),
        <>
            <div class="entete">
                <div>
                    <h1>{existe ? t('Modifier la commande n° :id', { id: commande.id }) : t('Nouvelle commande')}</h1>
                    <p>
                        <a href={existe ? `/commandes/${commande.id}` : '/commandes'}>{t('← Retour')}</a>
                    </p>
                </div>
            </div>

            {premiereErreur ? <div class="flash erreur">{premiereErreur}</div> : null}

            <form method="post" action={existe ? `/commandes/${commande.id}` : '/commandes'}>
                {existe ? <Methode m="PUT" /> : null}

                <div class="grille" style="grid-template-columns: minmax(0, 2fr) minmax(0, 1fr); align-items: start;">
                    <div class="card">
                        <div class="grille g-2">
                            <div>
                                <label for="client">{t('Client')}</label>
                                <input id="client" type="text" name="client" value={old(c, 'client', commande?.client)} required autofocus />
                            </div>
                            <div>
                                <label for="telephone">{t('Téléphone')}</label>
                                <input id="telephone" type="text" name="telephone" value={old(c, 'telephone', commande?.telephone)} inputmode="tel" />
                            </div>
                            <div>
                                <label for="date_retrait">{t('Date de retrait')}</label>
                                <input
                                    id="date_retrait"
                                    type="date"
                                    name="date_retrait"
                                    value={old(c, 'date_retrait', existe ? commande.date_retrait : aujourdhui(1))}
                                    min={existe ? undefined : aujourdhui()}
                                    required
                                />
                            </div>
                            <div>
                                <label for="heure_retrait">{t('Heure (facultatif)')}</label>
                                <input id="heure_retrait" type="time" name="heure_retrait" value={old(c, 'heure_retrait', commande?.heure_retrait)} />
                            </div>
                        </div>

                        <label for="description">{t('Ce que le client commande')}</label>
                        <textarea
                            id="description"
                            name="description"
                            rows={4}
                            required
                            placeholder={t('Exemple : gâteau au chocolat pour 20 personnes, écrit « Joyeux anniversaire Amina »')}
                        >
                            {old(c, 'description', commande?.description)}
                        </textarea>
                    </div>

                    <div class="card panier">
                        <h2>{t('Prix')}</h2>
                        <label for="prix">{t('Prix total (MRU)')}</label>
                        <input id="prix" type="number" name="prix" min="1" step="1" value={old(c, 'prix', commande?.prix)} required />

                        {!existe ? (
                            <>
                                <label for="acompte">{t('Acompte versé maintenant (MRU)')}</label>
                                <input
                                    id="acompte"
                                    type="number"
                                    name="acompte"
                                    min="0"
                                    step="1"
                                    value={old(c, 'acompte')}
                                    placeholder={t("0 = pas d'acompte")}
                                />
                                <div class="modes mt" id="modes-acompte">
                                    {Object.entries(MODES_PAIEMENT).map(([code, libelle]) => (
                                        <label>
                                            <input type="radio" name="mode_paiement" value={code} checked={old(c, 'mode_paiement', 'especes') === code} />{' '}
                                            <span>{t(libelle)}</span>
                                        </label>
                                    ))}
                                </div>
                                <p class="muted" style="font-size: .85rem;">
                                    {t("L'acompte est enregistré dans la caisse du jour.")}
                                </p>
                            </>
                        ) : (
                            <p class="muted" style="font-size: .9rem;">
                                {t('Déjà payé : :montant', { montant: mru(commande.paye, locale) })}
                            </p>
                        )}

                        <button class="btn btn-lg mt">{t('Enregistrer')}</button>
                    </div>
                </div>
            </form>
        </>,
    );
}
