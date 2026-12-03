# Portage Laravel → Cloudflare Workers (Hono + D1) : conventions

La version Laravel (dossier parent `..`) est la référence. Chaque page, chaque formulaire, chaque message et chaque règle doit se retrouver à l'identique : mêmes adresses, même HTML (mêmes classes CSS, `public/css/app.css` est une copie), mêmes textes français, mêmes calculs.

## Organisation

| Fichier | Rôle |
|---|---|
| `src/index.tsx` | Point d'entrée : langue, session, CSRF, `_method`, montage des modules. **Ne pas modifier.** |
| `src/routes/<module>.tsx` | Un module = un `new Hono<Env>()` exporté par défaut, avec les routes et les vues (JSX) du module. |
| `src/views/layout.tsx` | `page(c, titre, contenu, script?)`, `<Erreur c champ>`, `<Methode m="DELETE"/>`, `js(valeur)` |
| `src/lib/formulaire.ts` | `lireFormulaire(c)`, `valider(c, saisie, regles)`, `refuser(c, errors, saisie)`, `retour(c, {succes})`, `rediriger(c, url, succes)`, `old(c, cle, defaut)`, `erreur(c, cle)`, `lire(obj, 'a.b.0')` |
| `src/lib/format.ts` | `mru(n, locale)`, `qte(n, locale)`, `nombre(txt, locale)`, `format(d, 'd/m/Y H:i')`, `isoFormat(d, 'dddd D MMMM YYYY', locale)`, `aujourdhui(decalage)`, `ajouterJours`, `maintenant()`, `moisCourant(decalage)`, `bornesMois('2026-12')`, `arrondi3` |
| `src/lib/modeles.ts` | Constantes et règles métier : `MODES_PAIEMENT`, `STATUTS_COMMANDE`, `TYPES_MOUVEMENT`, `CATEGORIES_DEPENSE`, `UNITES`, libellés traduits, `quand()`, `estEnCours()`, `payeCommande()`, `encaisserCommande()`, `etatMatiere()`, `SQL_EN_ALERTE`, `mouvementStock()`, `resteDuTotal()`, `SQL_PAYE_ACHAT`, `ErreurValidation` |
| `src/lib/i18n.ts` | Traductions : `c.var.t('Texte français', { param })` ; `c.var.locale` vaut `'fr'` ou `'ar'` |
| `schema.sql` | Tables identiques aux migrations Laravel (+ `sessions`, `tentatives_connexion`). |

Variables de requête : `c.var.user` (`{ id, name, email }`), `c.var.t`, `c.var.locale`, `c.var.session`, `c.var.errors`, `c.var.old`. Base : `c.env.DB`.

## Équivalences Blade → JSX (hono/jsx)

- `{{ __('Texte') }}` → `{t('Texte')}` avec **la même clé française** que la vue Blade (elles existent déjà dans `src/lang/ar.json`). Le JSX échappe le texte tout seul.
- `{!! __('… :lien …', ['lien' => '<a…>']) !!}` → découper autour du lien, par exemple `{t('Aucun produit actif.')} <a href="/produits/create">{t('Ajoutez des produits')}</a>`, ou utiliser `raw()` de `hono/html` en échappant les morceaux. Réutiliser les clés existantes de `ar.json` quand c'est possible.
- `class="…"` (pas `className`), `for="…"` sur les `<label>`, `style="…"` en texte. Attributs booléens : `checked={cond}`, `selected={cond}`, `required`, `disabled={cond}`.
- `@csrf` → rien (la protection CSRF vérifie l'origine). `@method('DELETE')` → `<Methode m="DELETE" />` dans un `<form method="post">`.
- `onsubmit="return confirm(@js(__('…')))"` → `onsubmit={`return confirm(${js(t('…'))})`}`.
- `@error('champ') … @enderror` → `<Erreur c={c} champ="champ" />` ; `old('champ', $x)` → `old(c, 'champ', x)` ; `$errors->has('x')` → `!!c.var.errors['x']`.
- `@push('scripts') <script>…</script>` → 4e argument de `page(c, titre, contenu, script)` (texte JS). Valeurs PHP → `${js(valeur)}`.
- `route('produits.edit', $p)` → l'adresse en clair : `/produits/${p.id}/edit`.
- `session('succes')` est affiché par la mise en page. Pour envoyer un message : `return rediriger(c, '/produits', t('Produit ajouté.'))` ou `return retour(c, { succes: … })`.
- `mru($x)` → `mru(x, locale)` ; `qte($x)` → `qte(x, locale)` ; `$d->format('d/m/Y')` → `format(d, 'd/m/Y')` ; `$d->isoFormat('dddd D MMMM YYYY')` → `isoFormat(d, 'dddd D MMMM YYYY', locale)`.
- Pagination Laravel (`->paginate(n)` + `$x->links()`) : paramètre `?page=` avec `LIMIT/OFFSET` et liens « Précédent » / « Suivant » simples.

## Contrôleurs → routes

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

- Mêmes règles que Laravel, en texte (`Rule::in([...])` → `'in:' + Object.keys(MODES_PAIEMENT).join(',')` ; `Rule::unique('t','c')->ignore($id)` → `` `unique:t,c,${id}` ``). Les champs `lignes.*.x` sont gérés.
- `throw ValidationException::withMessages([...])` → `throw new ErreurValidation({ champ: t('…') }, saisie)`.
- Les formulaires envoient du texte : convertir avec `Number(...)` avant d'enregistrer. Les champs vides valent `null`.
- Modèle non trouvé (`findOrFail`) → `return c.notFound()`.

## Base D1

- `await db.prepare('SELECT … WHERE id = ?').bind(id).first<T>()` ; `.all<T>()` renvoie `{ results }` ; `.run()` pour écrire.
- Nouvel identifiant : `INSERT … RETURNING id` avec `.first<{ id: number }>()`.
- Plusieurs écritures qui vont ensemble : `await db.batch([stmt1, stmt2])` (une seule transaction). Pas de transaction interactive dans D1.
- `created_at` / `updated_at` ont une valeur par défaut ; mettre `updated_at = ?` avec `maintenant()` dans les `UPDATE`. Horodatages en UTC, format « AAAA-MM-JJ HH:MM:SS », comparables en texte (`created_at >= '2026-12-03 00:00:00'`). `whereDate('created_at', $jour)` → `substr(created_at, 1, 10) = ?`.
- Les booléens sont des entiers 0/1. Les quantités de stock sont des REAL : arrondir avec `arrondi3`.

## Traductions

- Toute clé française nouvelle (qui n'est pas déjà dans `src/lang/ar.json`) va dans le fichier JSON de fragments indiqué dans ta mission (pas dans `ar.json` directement, il sera fusionné ensuite). Même style que l'existant : flèches inversées en arabe, montants en « أوقية ».

## Tester son module

```powershell
# Base locale à part pour ne pas gêner les autres (remplacer X par la lettre de ta mission)
.\node_modules\.bin\wrangler.cmd d1 execute boulangerie --local --persist-to .wrangler/state-X --file=schema.sql
.\node_modules\.bin\wrangler.cmd dev --port 87XX --ip 127.0.0.1 --persist-to .wrangler/state-X
```

- Compte : `admin@boulangerie.local` / `boulangerie2026`. Pour un POST avec curl, ajouter `-H "Origin: http://127.0.0.1:87XX"` (sinon refus CSRF) et garder les cookies (`-c cj -b cj`).
- Vérifier les types : `.\node_modules\.bin\tsc.cmd --noEmit` (ne corriger que les erreurs de ses propres fichiers).
- npm et npx : dans PowerShell, `& "C:\Program Files\nodejs\npm.cmd"` ; dans Bash, utiliser directement `./node_modules/.bin/…`.
