# Notes pour les développeurs

Application Cloudflare Workers + Hono + D1. Les pages sont générées côté serveur en JSX (`hono/jsx`), sans framework côté navigateur.

## Organisation

| Fichier | Rôle |
|---|---|
| `src/index.tsx` | Point d'entrée : `_method`, CSRF, langue, session, comptage des visites, connexion, montage des modules. |
| `src/routes/<module>.tsx` | Un module = un `new Hono<Env>()` exporté par défaut, avec ses routes et ses pages. |
| `src/views/layout.tsx` | `page(c, titre, contenu, script?)`, `<Erreur c champ>`, `<Methode m="DELETE"/>`, `js(valeur)` ; en-tête avec les onglets (liste ONGLETS) et listes en cartes sur petit écran. |
| `src/lib/formulaire.ts` | `lireFormulaire(c)`, `valider(c, saisie, regles)`, `refuser(c, errors, saisie)`, `retour(c, {succes})`, `rediriger(c, url, succes)`, `old(c, cle, defaut)`, `erreur(c, cle)`, `lire(obj, 'a.b.0')` |
| `src/lib/format.ts` | `mru(n, locale)`, `qte(n, locale)`, `nombre(txt, locale)`, `format(d, 'd/m/Y H:i')`, `isoFormat(d, 'dddd D MMMM YYYY', locale)`, `aujourdhui(decalage)`, `ajouterJours`, `maintenant()`, `moisCourant(decalage)`, `bornesMois('2026-12')`, `arrondi3` |
| `src/lib/modeles.ts` | Constantes et règles métier : modes de paiement, statuts de commande, types de mouvement, catégories de dépense, unités, `mouvementStock()`, `resteDuTotal()`, `ErreurValidation`… |
| `src/lib/i18n.ts` | Traductions : `c.var.t('Texte français', { param })` ; `c.var.locale` vaut `'fr'` ou `'ar'` |
| `src/lib/session.ts` | Sessions en base D1, messages flash, `authentifie` |
| `src/lib/visites.ts` | Comptage des visites (table `visits`) |
| `schema.sql` | Toutes les tables et les données d'exemple. |

Variables de requête : `c.var.user` (`{ id, name, email }`), `c.var.t`, `c.var.locale`, `c.var.session`, `c.var.errors`, `c.var.old`. Base : `c.env.DB`.

## Pages (JSX)

- Texte : `{t('Texte')}`. Le JSX échappe le texte tout seul. Pour un texte avec un lien, découper autour du lien ou utiliser `raw()` de `hono/html` en échappant les morceaux.
- `class="…"` (pas `className`), `for="…"` sur les `<label>`, `style="…"` en texte. Attributs booléens : `checked={cond}`, `selected={cond}`, `required`, `disabled={cond}`.
- Formulaires : la protection CSRF vérifie l'origine, il n'y a pas de jeton à ajouter. Pour DELETE / PUT : `<Methode m="DELETE" />` dans un `<form method="post">`.
- Confirmation : `onsubmit={`return confirm(${js(t('…'))})`}`.
- Erreurs et ancienne saisie : `<Erreur c={c} champ="champ" />`, `old(c, 'champ', x)`, `!!c.var.errors['x']`.
- JavaScript de la page : 4e argument de `page(c, titre, contenu, script)` (texte JS). Valeurs du serveur → `${js(valeur)}`.
- Messages : `return rediriger(c, '/produits', t('Produit ajouté.'))` ou `return retour(c, { succes: … })` ; la mise en page les affiche.
- Sur téléphone, les tableaux de `main` deviennent des cartes (titre de colonne devant chaque valeur). Les tableaux de saisie ont la classe `saisie` ; le ticket (`.ticket`) garde sa forme.

## Routes et validation

```tsx
app.post('/produits', async (c) => {
    const t = c.var.t;
    const saisie = await lireFormulaire(c);
    const v = await valider(c, saisie, {
        nom: 'required|string|max:100',
        prix: 'required|integer|min:1|max:10000000',
        categorie_id: 'nullable|exists:categories,id',
    });
    if (!v.ok) return refuser(c, v.errors, saisie);
    // … requêtes D1 …
    return rediriger(c, '/produits', t('Produit « :nom » ajouté.', { nom: v.data.nom }));
});
```

- Règles en texte : `required`, `nullable`, `integer`, `numeric`, `string`, `boolean`, `array`, `email`, `min`, `max`, `gt`, `in:a,b`, `date_format`, `before_or_equal`, `after_or_equal`, `exists:table,colonne`, `unique:table,colonne,idIgnoré`, `distinct`. Les champs `lignes.*.x` sont gérés.
- Erreur métier pendant l'enregistrement : `throw new ErreurValidation({ champ: t('…') }, saisie)`.
- Les formulaires envoient du texte : convertir avec `Number(...)` avant d'enregistrer. Les champs vides valent `null`.
- Élément introuvable → `return c.notFound()`.

## Base D1

- `await db.prepare('SELECT … WHERE id = ?').bind(id).first<T>()` ; `.all<T>()` renvoie `{ results }` ; `.run()` pour écrire.
- Nouvel identifiant : `INSERT … RETURNING id` avec `.first<{ id: number }>()`.
- Plusieurs écritures qui vont ensemble : `await db.batch([stmt1, stmt2])` (une seule transaction). Pas de transaction interactive dans D1.
- `created_at` / `updated_at` ont une valeur par défaut ; mettre `updated_at = ?` avec `maintenant()` dans les `UPDATE`. Horodatages en UTC, format « AAAA-MM-JJ HH:MM:SS », comparables en texte. Un jour : `substr(created_at, 1, 10) = ?`.
- Les booléens sont des entiers 0/1. Les quantités de stock sont des REAL : arrondir avec `arrondi3`.
- Nouvelle table : l'ajouter dans `schema.sql` (`CREATE TABLE IF NOT EXISTS`). Une nouvelle colonne sur une table existante demande un `ALTER TABLE` à lancer une fois sur la base en ligne (`npx wrangler d1 execute boulangerie --remote --command "…"`).

## Traductions

Toute phrase nouvelle passe par `t('…')` et reçoit sa traduction dans `src/lang/ar.json` (la clé est le texte français). En arabe : flèches inversées, montants en « أوقية ».

## Tester

```powershell
npx wrangler d1 execute boulangerie --local --file=schema.sql
npx wrangler dev
```

- Compte local : `admin@boulangerie.local` / `boulangerie2026`. Pour un POST avec curl, ajouter `-H "Origin: http://127.0.0.1:8787"` (sinon refus CSRF) et garder les cookies (`-c cj -b cj`).
- Vérifier les types : `npm run check`.
