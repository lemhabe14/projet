# Boulangerie ERP — version Cloudflare (gratuite, en ligne 24 h/24)

La même application que la version Laravel (dossier parent), réécrite pour tourner sur l'offre **gratuite** de Cloudflare. Elle reste en ligne même quand le PC est éteint.

| Partie | Technologie |
|---|---|
| Serveur | Cloudflare Workers + [Hono](https://hono.dev) (TypeScript), pages générées côté serveur (JSX) |
| Base de données | Cloudflare D1 (SQLite) — `schema.sql` |
| Interface | HTML + CSS (`public/css/app.css`) + un peu de JavaScript, en français et en arabe |
| Connexion | Session en base D1 (cookie HttpOnly), mots de passe hachés en PBKDF2-SHA256 (Web Crypto) |

Modules : tableau de bord, caisse et ticket, ventes et clôture, commandes clients, production du jour, stock des matières premières, achats et fournisseurs, dépenses, produits et catégories.

## Commandes (Windows, PowerShell, dans ce dossier `cloudflare`)

1. Installer :

   ```powershell
   npm install
   ```

2. Se connecter à Cloudflare (ouvre le navigateur pour autoriser) :

   ```powershell
   npx wrangler login
   ```

3. Créer la base D1, puis copier l'identifiant affiché (`database_id`) dans `wrangler.jsonc` :

   ```powershell
   npx wrangler d1 create boulangerie
   ```

4. Créer les tables et les données d'exemple, en local et en ligne :

   ```powershell
   npx wrangler d1 execute boulangerie --local --file=schema.sql
   ```

   ```powershell
   npx wrangler d1 execute boulangerie --remote --file=schema.sql
   ```

5. Tester sur le PC (http://127.0.0.1:8787) :

   ```powershell
   npx wrangler dev
   ```

6. Mettre en ligne (donne le lien `https://boulangerie-erp.<votre-sous-domaine>.workers.dev`) :

   ```powershell
   npx wrangler deploy
   ```

## Compte administrateur

`schema.sql` crée le compte `admin@boulangerie.local` avec le mot de passe `boulangerie2026`. **Changez-le avant de partager le lien** :

```powershell
npm run admin -- admin@boulangerie.local "NouveauMotDePasse" Admin
```

```powershell
npx wrangler d1 execute boulangerie --remote --file=admin.sql
```

La même commande crée un autre compte si l'e-mail est différent (tous les comptes ont accès à tout, il n'y a pas de rôles). Supprimez ensuite `admin.sql` (il n'est pas envoyé sur GitHub).

## Recettes : produits et stock reliés

Dans **Produits → Modifier**, la partie « Recette (pour 1 pièce) » indique les matières du stock utilisées pour fabriquer une pièce (exemple : Baguette = 0,25 kg de farine + 0,005 kg de sel). Quand la production du jour est enregistrée, ces quantités sont retirées du stock (mouvement « Production » dans l'historique de la matière). Corriger ou vider une ligne de production remet la différence dans le stock.

Une base créée **avant** les recettes doit être mise à jour une seule fois :

```powershell
npx wrangler d1 execute boulangerie --remote --file=migrations/2026-12-04-recettes.sql
```

## Voir les visites

Chaque visite est comptée dans la table `visits` de D1 : une ligne par visiteur et par jour, avec l'appareil (Téléphone, Tablette, Ordinateur), le système (Android, iPhone, Windows…), le navigateur, le pays, le nombre d'écrans ouverts et si la personne s'est connectée.

Dans Cloudflare : **Storage & databases → D1 → boulangerie → Console**, puis coller :

```sql
select day as jour, device as appareil, os as systeme, browser as navigateur,
       page_views as ecrans, logged_in as connecte,
       time(first_at / 1000, 'unixepoch') as premiere_heure,
       time(last_at / 1000, 'unixepoch') as derniere_heure
from visits order by last_at desc;
```

## Langues

Lien « Français · العربية » dans le menu et sur la page de connexion. Les traductions sont dans `src/lang/ar.json` (la clé est le texte français), les messages d'erreur dans `src/lang/validation.json`.

## Limites de l'offre gratuite

100 000 requêtes par jour, 5 Go de base D1, 5 millions de lectures et 100 000 écritures par jour : largement assez pour une boulangerie.

## Pour les développeurs

Les conventions de portage (équivalences Laravel → Hono) sont dans `docs/PORTAGE.md`. Vérification des types : `npm run check`.
