# Boulangerie ERP

ERP simple pour gérer une boulangerie, en ligne 24 h/24 sur l'offre **gratuite** de Cloudflare (il reste disponible quand le PC est éteint).

Lien en ligne : https://boulangerie-erp.appartements-erp.workers.dev

| Partie | Technologie |
|---|---|
| Serveur | Cloudflare Workers + [Hono](https://hono.dev) (TypeScript), pages générées côté serveur (JSX) |
| Base de données | Cloudflare D1 (SQLite) : `schema.sql` |
| Interface | HTML + CSS (`public/css/app.css`) + un peu de JavaScript, en français et en arabe |
| Connexion | Session en base D1 (cookie HttpOnly), mots de passe hachés en PBKDF2-SHA256 |

Modules : tableau de bord, caisse et ticket, ventes et clôture, commandes clients, production du jour, stock des matières premières, recettes (produits reliés au stock), achats et fournisseurs, dépenses, produits et catégories. Tous les comptes ont accès à tout (pas de rôles). Le détail est dans [docs/fonctionnalites.md](docs/fonctionnalites.md).

## Installation (Windows, PowerShell, dans ce dossier)

Il faut [Node.js](https://nodejs.org) (version 20 ou plus) et un compte Cloudflare gratuit.

1. Installer les dépendances :

   ```powershell
   npm install
   ```

2. Se connecter à Cloudflare (ouvre le navigateur pour autoriser) :

   ```powershell
   npx wrangler login
   ```

3. Seulement pour une **nouvelle** installation : créer la base D1, puis copier l'identifiant affiché (`database_id`) dans `wrangler.jsonc` :

   ```powershell
   npx wrangler d1 create boulangerie
   ```

4. Créer les tables et les données d'exemple (sans risque si elles existent déjà) :

   ```powershell
   npx wrangler d1 execute boulangerie --local --file=schema.sql
   ```

   ```powershell
   npx wrangler d1 execute boulangerie --remote --file=schema.sql
   ```

## Lancer en local

```powershell
npx wrangler dev
```

L'application s'ouvre sur http://127.0.0.1:8787 avec la base locale (dossier `.wrangler`, séparée de la base en ligne).

## Mettre en ligne

```powershell
npx wrangler deploy
```

Le lien `https://boulangerie-erp.<votre-sous-domaine>.workers.dev` est affiché à la fin.

### Mise à jour de la base en ligne

`schema.sql` crée seulement ce qui manque, il ne modifie pas une table existante. Les changements de structure sont dans `migrations/`, à lancer une seule fois sur une base créée avant eux :

```powershell
npx wrangler d1 execute boulangerie --remote --file=migrations/2026-12-04-recettes.sql
```

## Compte administrateur

`schema.sql` crée le compte `admin@boulangerie.local` avec le mot de passe `boulangerie2026`. **Changez-le avant de partager le lien** :

```powershell
npm run admin -- admin@boulangerie.local "NouveauMotDePasse" Admin
```

```powershell
npx wrangler d1 execute boulangerie --remote --file=admin.sql
```

La même commande crée un autre compte si l'e-mail est différent. Supprimez ensuite `admin.sql` (il n'est pas envoyé sur GitHub).

## Recettes : produits et stock reliés

Dans **Produits → Modifier**, la partie « Recette (pour 1 pièce) » indique les matières du stock utilisées pour fabriquer une pièce (exemple : Baguette = 0,25 kg de farine + 0,005 kg de sel). Quand la production du jour est enregistrée, ces quantités sont retirées du stock (mouvement « Production » dans l'historique de la matière). Corriger ou vider une ligne de production remet la différence dans le stock.

Si le stock ne suffit pas, la production est **refusée** (rien n'est enregistré) avec la quantité qui manque. Le formulaire du produit affiche le stock de chaque matière et prévient si une recette demande plus que le stock actuel pour 1 pièce.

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

## Organisation du projet

```
src/index.tsx        point d'entrée (session, langue, protection CSRF, modules)
src/routes/          un fichier par module (routes + pages)
src/views/           mise en page commune et vues des commandes
src/lib/             formulaires et validation, formats, règles métier, session, visites
src/lang/            traductions arabes et messages de validation
public/              fichiers statiques (CSS, robots.txt)
schema.sql           tables et données d'exemple
migrations/          mises à jour de la base en ligne
scripts/             création ou changement d'un compte (npm run admin)
docs/                fonctionnalités et notes pour les développeurs
```

Vérification des types : `npm run check`. Conventions de code : [docs/DEVELOPPEMENT.md](docs/DEVELOPPEMENT.md).

## Limites de l'offre gratuite

100 000 requêtes par jour, 5 Go de base D1, 5 millions de lectures et 100 000 écritures par jour : largement assez pour une boulangerie.

## Ancienne version Laravel

La première version (Laravel 12) a été retirée. Elle reste disponible dans Git avec le tag `laravel-backup`.
