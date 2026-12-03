/** @jsxImportSource hono/jsx */
// Stock des matières premières (équivalent de MatiereController et des vues stock/*).
import { Hono, type Context } from 'hono';
import type { Env } from '../types';
import { lireFormulaire, old, rediriger, refuser, retour, valider, type Saisie } from '../lib/formulaire';
import { arrondi3, format, maintenant, qte } from '../lib/format';
import { ErreurValidation, UNITES, etatMatiere, libelleType, mouvementStock, type Matiere } from '../lib/modeles';
import { Erreur, Methode, js, page } from '../views/layout';

const app = new Hono<Env>();

type Mouvement = {
    id: number;
    type: string;
    quantite: number;
    stock_apres: number;
    note: string | null;
    created_at: string;
    user_name: string | null;
};

/** Pastille d'état (équivalent de stock/_etat.blade.php). */
function Etat({ c, matiere }: { c: Context<Env>; matiere: Matiere }) {
    const t = c.var.t;
    switch (etatMatiere(matiere)) {
        case 'epuise':
            return <span class="badge danger">✕ {t('Épuisé')}</span>;
        case 'bas':
            return <span class="badge alerte">⚠ {t('Stock bas')}</span>;
        default:
            return <span class="badge ok">✓ {t('OK')}</span>;
    }
}

/** Première erreur de validation (équivalent de $errors->first()). */
function PremiereErreur({ c }: { c: Context<Env> }) {
    const premiere = Object.values(c.var.errors)[0];
    return premiere ? <div class="flash erreur">{premiere}</div> : null;
}

async function trouver(c: Context<Env>): Promise<Matiere | null> {
    const id = Number(c.req.param('id'));
    return c.env.DB.prepare('SELECT id, nom, unite, stock, seuil_alerte FROM matieres WHERE id = ?').bind(id).first<Matiere>();
}

const enNombre = (v: unknown): number | null => (v === null || v === undefined || v === '' ? null : Number(String(v).replace(',', '.')));

const seuilTexte = (m: Matiere, locale: Env['Variables']['locale']) => (m.seuil_alerte !== null ? `${qte(m.seuil_alerte, locale)} ${m.unite}` : '—');

/** Règles communes à la création et à la modification. */
function validerMatiere(c: Context<Env>, saisie: Saisie, matiere: Matiere | null = null) {
    return valider(c, saisie, {
        nom: `required|string|max:100|unique:matieres,nom${matiere ? ',' + matiere.id : ''}`,
        unite: 'required|string|max:20',
        seuil_alerte: 'nullable|numeric|min:0|max:9999999',
    });
}

// ---------- Liste ----------

app.get('/stock', async (c) => {
    const t = c.var.t;
    const locale = c.var.locale;
    const { results: matieres } = await c.env.DB.prepare('SELECT id, nom, unite, stock, seuil_alerte FROM matieres ORDER BY nom').all<Matiere>();
    const nbAlertes = matieres.filter((m) => etatMatiere(m) !== 'ok').length;

    return page(
        c,
        t('Stock'),
        <>
            <div class="entete">
                <div>
                    <h1>{t('Stock des matières premières')}</h1>
                    <p>
                        {t(':nb matière(s)', { nb: matieres.length })}
                        {nbAlertes > 0 && (
                            <>
                                {' · '}
                                <strong style="color: #8a4b00;">⚠ {t(':nb à racheter', { nb: nbAlertes })}</strong>
                            </>
                        )}
                    </p>
                </div>
                <a href="/stock/create" class="btn">
                    + {t('Nouvelle matière')}
                </a>
            </div>

            <PremiereErreur c={c} />

            <div class="card">
                {matieres.length === 0 ? (
                    <p class="muted">
                        {t('Aucune matière première.')} <a href="/stock/create">{t('Ajoutez la farine, le sucre, la levure…')}</a>
                    </p>
                ) : (
                    <>
                        <table>
                            <thead>
                                <tr>
                                    <th>{t('Matière')}</th>
                                    <th class="right">{t('En stock')}</th>
                                    <th class="right">{t("Seuil d'alerte")}</th>
                                    <th>{t('État')}</th>
                                    <th>{t('Entrée / sortie rapide')}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {matieres.map((matiere) => (
                                    <tr>
                                        <td>
                                            <a href={`/stock/${matiere.id}`}>
                                                <strong>{matiere.nom}</strong>
                                            </a>
                                        </td>
                                        <td class="right nowrap">
                                            <strong>{qte(matiere.stock, locale)}</strong> {matiere.unite}
                                        </td>
                                        <td class="right nowrap muted">{seuilTexte(matiere, locale)}</td>
                                        <td>
                                            <Etat c={c} matiere={matiere} />
                                        </td>
                                        <td>
                                            <form method="post" action={`/stock/${matiere.id}/mouvements`} class="inline">
                                                <select name="type" aria-label={t('Type de mouvement pour :matiere', { matiere: matiere.nom })}>
                                                    <option value="sortie">− {t('Sortie')}</option>
                                                    <option value="entree">+ {t('Entrée')}</option>
                                                </select>
                                                <input
                                                    type="number"
                                                    name="quantite"
                                                    min="0"
                                                    step="any"
                                                    required
                                                    class="qte-saisie"
                                                    aria-label={t('Quantité de :matiere en :unite', { matiere: matiere.nom, unite: matiere.unite })}
                                                    placeholder={matiere.unite}
                                                />
                                                <button class="btn btn-2 btn-sm">{t('OK')}</button>
                                            </form>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        <p class="muted mt" style="font-size: .9rem; margin-bottom: 0;">
                            {t(
                                'Sortie = utilisée pour la production. Entrée = achat ou livraison. Pour corriger le stock après un comptage, ouvrez la matière et faites un inventaire.',
                            )}
                        </p>
                    </>
                )}
            </div>
        </>,
    );
});

// ---------- Formulaire (création / modification) ----------

function formulaire(c: Context<Env>, matiere: Matiere | null) {
    const t = c.var.t;
    const existe = matiere !== null;
    const m = matiere ?? { id: 0, nom: '', unite: 'kg', stock: 0, seuil_alerte: null };
    const retourUrl = existe ? `/stock/${m.id}` : '/stock';

    return page(
        c,
        existe ? t('Modifier une matière') : t('Nouvelle matière'),
        <>
            <div class="entete">
                <div>
                    <h1>{existe ? t('Modifier « :nom »', { nom: m.nom }) : t('Nouvelle matière première')}</h1>
                    <p>
                        <a href={retourUrl}>{t('← Retour')}</a>
                    </p>
                </div>
            </div>

            <div class="card" style="max-width: 520px;">
                <form method="post" action={existe ? `/stock/${m.id}` : '/stock'}>
                    {existe && <Methode m="PUT" />}

                    <label for="nom">{t('Nom')}</label>
                    <input id="nom" type="text" name="nom" value={old(c, 'nom', m.nom)} placeholder={t('Farine, sucre, levure, gaz…')} required autofocus />
                    <Erreur c={c} champ="nom" />

                    <label for="unite">{t('Unité')}</label>
                    <input id="unite" type="text" name="unite" value={old(c, 'unite', m.unite)} list="unites" required />
                    <datalist id="unites">
                        {UNITES.map((unite) => (
                            <option value={unite} />
                        ))}
                    </datalist>
                    <Erreur c={c} champ="unite" />

                    {!existe && (
                        <>
                            <label for="stock_initial">{t('Stock actuel')}</label>
                            <input id="stock_initial" type="number" name="stock_initial" min="0" step="any" value={old(c, 'stock_initial')} placeholder="0" />
                            <Erreur c={c} champ="stock_initial" />
                        </>
                    )}

                    <label for="seuil_alerte">{t("Seuil d'alerte")}</label>
                    <input
                        id="seuil_alerte"
                        type="number"
                        name="seuil_alerte"
                        min="0"
                        step="any"
                        value={String(old(c, 'seuil_alerte', m.seuil_alerte))}
                        placeholder={t('Exemple : 50')}
                    />
                    <div class="muted" style="font-size: .9rem; margin-top: 4px;">
                        {t("Quand le stock descend à ce niveau, une alerte s'affiche sur le tableau de bord.")}
                    </div>
                    <Erreur c={c} champ="seuil_alerte" />

                    <div class="inline mt">
                        <button class="btn">{t('Enregistrer')}</button>
                        <a href={retourUrl} class="btn btn-2">
                            {t('Annuler')}
                        </a>
                    </div>
                </form>

                {existe && (
                    <form
                        method="post"
                        action={`/stock/${m.id}`}
                        class="mt"
                        onsubmit={`return confirm(${js(t('Supprimer « :nom » et tout son historique de stock ?', { nom: m.nom }))})`}
                    >
                        <Methode m="DELETE" />
                        <button class="btn btn-danger btn-sm">{t('Supprimer cette matière')}</button>
                    </form>
                )}
            </div>
        </>,
    );
}

app.get('/stock/create', (c) => formulaire(c, null));

app.post('/stock', async (c) => {
    const t = c.var.t;
    const db = c.env.DB;
    const saisie = await lireFormulaire(c);
    const v = await validerMatiere(c, saisie);
    if (!v.ok) return refuser(c, v.errors, saisie, '/stock/create');
    const v2 = await valider(c, saisie, { stock_initial: 'nullable|numeric|min:0|max:9999999' });
    if (!v2.ok) return refuser(c, v2.errors, saisie, '/stock/create');

    const nom = String(v.data.nom);
    const stockInitial = enNombre(v2.data.stock_initial) ?? 0;
    const now = maintenant();
    const instructions = [
        db
            .prepare('INSERT INTO matieres (nom, unite, stock, seuil_alerte, created_at, updated_at) VALUES (?, ?, 0, ?, ?, ?) RETURNING id')
            .bind(nom, String(v.data.unite), enNombre(v.data.seuil_alerte), now, now),
    ];
    if (stockInitial > 0) {
        // Stock de départ : enregistré comme un inventaire (dans la même transaction)
        const stock = arrondi3(stockInitial);
        instructions.push(
            db.prepare('UPDATE matieres SET stock = ?, updated_at = ? WHERE id = (SELECT MAX(id) FROM matieres)').bind(stock, now),
            db
                .prepare(
                    `INSERT INTO mouvements_stock (matiere_id, user_id, type, quantite, stock_apres, note, created_at, updated_at)
                     VALUES ((SELECT MAX(id) FROM matieres), ?, 'inventaire', ?, ?, 'Stock de départ', ?, ?)`,
                )
                .bind(c.var.user!.id, stock, stock, now, now),
        );
    }
    await db.batch(instructions);

    return rediriger(c, '/stock', t(':nom ajouté(e) au stock.', { nom }));
});

// ---------- Fiche d'une matière ----------

app.get('/stock/:id{[0-9]+}', async (c) => {
    const t = c.var.t;
    const locale = c.var.locale;
    const matiere = await trouver(c);
    if (!matiere) return c.notFound();
    const { results: mouvements } = await c.env.DB.prepare(
        `SELECT m.id, m.type, m.quantite, m.stock_apres, m.note, m.created_at, u.name AS user_name
         FROM mouvements_stock m LEFT JOIN users u ON u.id = m.user_id
         WHERE m.matiere_id = ? ORDER BY m.id DESC LIMIT 100`,
    )
        .bind(matiere.id)
        .all<Mouvement>();
    // Produits qui utilisent cette matière
    const { results: recettes } = await c.env.DB.prepare(
        `SELECT r.produit_id, r.quantite, p.nom AS produit_nom
         FROM recettes r JOIN produits p ON p.id = r.produit_id
         WHERE r.matiere_id = ? ORDER BY p.nom`,
    )
        .bind(matiere.id)
        .all<{ produit_id: number; quantite: number; produit_nom: string }>();

    return page(
        c,
        matiere.nom,
        <>
            <div class="entete">
                <div>
                    <h1>{matiere.nom}</h1>
                    <p>
                        <a href="/stock">{t('← Retour au stock')}</a>
                    </p>
                </div>
                <a href={`/stock/${matiere.id}/edit`} class="btn btn-2">
                    {t('Modifier')}
                </a>
            </div>

            <PremiereErreur c={c} />

            <div class="grille g-4">
                <div class="card tuile">
                    <div class="label">{t('En stock')}</div>
                    <div class="valeur">
                        {qte(matiere.stock, locale)} {matiere.unite}
                    </div>
                    <div class="detail">
                        <Etat c={c} matiere={matiere} />
                    </div>
                </div>
                <div class="card tuile">
                    <div class="label">{t("Seuil d'alerte")}</div>
                    <div class="valeur">{seuilTexte(matiere, locale)}</div>
                    <div class="detail">
                        {matiere.seuil_alerte === null ? t('Pas de seuil : alerte seulement à 0') : t('Alerte à ce niveau ou en dessous')}
                    </div>
                </div>
            </div>

            <p class="muted">
                {recettes.length === 0 ? (
                    t("Cette matière n'est dans aucune recette : seules les sorties notées ici la retirent du stock.")
                ) : (
                    <>
                        {t('Utilisée dans les recettes (pour 1 pièce) :')}{' '}
                        {recettes.map((r, i) => (
                            <>
                                <a href={`/produits/${r.produit_id}/edit`}>{r.produit_nom}</a> ({qte(r.quantite, locale)} {matiere.unite})
                                {i === recettes.length - 1 ? '.' : ', '}
                            </>
                        ))}
                    </>
                )}
            </p>

            <div class="grille g-2 mt" style="align-items: start;">
                <div class="card">
                    <h2>{t('Entrée ou sortie')}</h2>
                    <form method="post" action={`/stock/${matiere.id}/mouvements`}>
                        <div class="modes" style="grid-template-columns: repeat(2, 1fr);">
                            <label>
                                <input type="radio" name="type" value="sortie" checked={old(c, 'type', 'sortie') === 'sortie'} /> <span>− {t('Sortie (utilisé)')}</span>
                            </label>
                            <label>
                                <input type="radio" name="type" value="entree" checked={old(c, 'type') === 'entree'} /> <span>+ {t('Entrée (reçu)')}</span>
                            </label>
                        </div>
                        <label for="quantite">{t('Quantité (:unite)', { unite: matiere.unite })}</label>
                        <input id="quantite" type="number" name="quantite" min="0" step="any" required />
                        <label for="note">{t('Note (facultatif)')}</label>
                        <input id="note" type="text" name="note" maxlength={255} placeholder={t('Exemple : livraison du fournisseur')} />
                        <button class="btn mt">{t('Enregistrer')}</button>
                    </form>
                </div>

                <div class="card">
                    <h2>{t('Inventaire')}</h2>
                    <p class="muted" style="margin-top: 0;">
                        {t("Après avoir compté le stock réel, saisissez la quantité trouvée. Le stock sera corrigé et la différence notée dans l'historique.")}
                    </p>
                    <form method="post" action={`/stock/${matiere.id}/mouvements`}>
                        <input type="hidden" name="type" value="inventaire" />
                        <label for="compte">{t('Quantité comptée (:unite)', { unite: matiere.unite })}</label>
                        <input id="compte" type="number" name="quantite" min="0" step="any" required />
                        <button class="btn btn-2 mt">{t('Corriger le stock')}</button>
                    </form>
                </div>
            </div>

            <div class="card mt">
                <h2>{t('Historique')}</h2>
                {mouvements.length === 0 ? (
                    <p class="muted">{t('Aucun mouvement.')}</p>
                ) : (
                    <>
                        <table>
                            <thead>
                                <tr>
                                    <th>{t('Date')}</th>
                                    <th>{t('Type')}</th>
                                    <th class="right">{t('Variation')}</th>
                                    <th class="right">{t('Stock après')}</th>
                                    <th>{t('Note')}</th>
                                    <th>{t('Par')}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {mouvements.map((m) => (
                                    <tr>
                                        <td class="nowrap">{format(m.created_at, 'd/m/Y H:i')}</td>
                                        <td>{libelleType(m.type, t)}</td>
                                        <td class="right nowrap">
                                            {m.quantite > 0 ? '+' : ''}
                                            {qte(m.quantite, locale)} {matiere.unite}
                                        </td>
                                        <td class="right nowrap">
                                            {qte(m.stock_apres, locale)} {matiere.unite}
                                        </td>
                                        <td class="muted">{m.note}</td>
                                        <td class="muted">{m.user_name ?? '—'}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        {mouvements.length === 100 && (
                            <p class="muted" style="font-size: .9rem;">
                                {t('Seuls les 100 derniers mouvements sont affichés.')}
                            </p>
                        )}
                    </>
                )}
            </div>
        </>,
    );
});

app.get('/stock/:id{[0-9]+}/edit', async (c) => {
    const matiere = await trouver(c);
    if (!matiere) return c.notFound();
    return formulaire(c, matiere);
});

const modifier = async (c: Context<Env>) => {
    const t = c.var.t;
    const matiere = await trouver(c);
    if (!matiere) return c.notFound();
    const saisie = await lireFormulaire(c);
    const v = await validerMatiere(c, saisie, matiere);
    if (!v.ok) return refuser(c, v.errors, saisie, `/stock/${matiere.id}/edit`);

    await c.env.DB.prepare('UPDATE matieres SET nom = ?, unite = ?, seuil_alerte = ?, updated_at = ? WHERE id = ?')
        .bind(String(v.data.nom), String(v.data.unite), enNombre(v.data.seuil_alerte), maintenant(), matiere.id)
        .run();

    return rediriger(c, `/stock/${matiere.id}`, t('Matière modifiée.'));
};
app.put('/stock/:id{[0-9]+}', modifier);
app.patch('/stock/:id{[0-9]+}', modifier);

app.delete('/stock/:id{[0-9]+}', async (c) => {
    const t = c.var.t;
    const db = c.env.DB;
    const matiere = await trouver(c);
    if (!matiere) return c.notFound();
    // Comme les clés étrangères : l'historique part avec la matière, les lignes d'achat gardent leur désignation
    await db.batch([
        db.prepare('DELETE FROM mouvements_stock WHERE matiere_id = ?').bind(matiere.id),
        db.prepare('DELETE FROM recettes WHERE matiere_id = ?').bind(matiere.id),
        db.prepare('UPDATE achat_lignes SET matiere_id = NULL WHERE matiere_id = ?').bind(matiere.id),
        db.prepare('DELETE FROM matieres WHERE id = ?').bind(matiere.id),
    ]);

    return rediriger(c, '/stock', t(':nom supprimé(e) du stock.', { nom: matiere.nom }));
});

// ---------- Entrée, sortie ou inventaire ----------

app.post('/stock/:id{[0-9]+}/mouvements', async (c) => {
    const t = c.var.t;
    const locale = c.var.locale;
    const matiere = await trouver(c);
    if (!matiere) return c.notFound();
    const saisie = await lireFormulaire(c);
    const inventaire = saisie.type === 'inventaire';
    const v = await valider(c, saisie, {
        type: 'required|in:entree,sortie,inventaire', // « production » : seulement depuis la page Production
        quantite: ['required', 'numeric', 'max:9999999', inventaire ? 'min:0' : 'gt:0'],
        note: 'nullable|string|max:255',
    });
    if (!v.ok) {
        // Message personnalisé de la règle gt:0 (« quantite.gt » dans Laravel)
        const q = enNombre(saisie.quantite);
        if (v.errors.quantite && !inventaire && q !== null && !isNaN(q) && q <= 9999999 && !(q > 0)) {
            v.errors.quantite = t('La quantité doit être plus grande que 0.');
        }
        return refuser(c, v.errors, saisie, `/stock/${matiere.id}`);
    }

    const type = v.data.type as 'entree' | 'sortie' | 'inventaire';
    const quantite = enNombre(v.data.quantite)!;
    let stock: number;
    try {
        ({ stock } = await mouvementStock(c, matiere.id, type, quantite, c.var.user!.id, (v.data.note as string | null) ?? null));
    } catch (e) {
        // Garde la saisie, comme une ValidationException de Laravel
        if (e instanceof ErreurValidation) throw new ErreurValidation(e.errors, saisie);
        throw e;
    }

    const valeurs = { quantite: qte(quantite, locale), unite: matiere.unite, nom: matiere.nom };
    const message =
        type === 'entree'
            ? t('Entrée de :quantite :unite de :nom.', valeurs)
            : type === 'sortie'
              ? t('Sortie de :quantite :unite de :nom.', valeurs)
              : t('Inventaire de :nom : :quantite :unite.', valeurs);

    return retour(c, { succes: message + ' ' + t('Stock : :quantite :unite.', { quantite: qte(stock, locale), unite: matiere.unite }) }, `/stock/${matiere.id}`);
});

export default app;
