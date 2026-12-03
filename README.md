# Boulangerie ERP

ERP simple pour une boulangerie, en Laravel 12. Liste des fonctionnalités : [docs/fonctionnalites.md](docs/fonctionnalites.md).

## Installation

```bash
composer install
cp .env.example .env
php artisan key:generate
php artisan migrate --seed
php artisan serve
```

Puis ouvrir http://localhost:8000.

## Premier utilisateur

`php artisan migrate --seed` crée le premier utilisateur à partir de `ADMIN_EMAIL` et `ADMIN_PASSWORD`
dans `.env` (valeurs par défaut dans `database/seeders/DatabaseSeeder.php`, à changer avant la production).

## Produits d'exemple

Pour essayer l'application avec quelques produits (prix fictifs) :

```bash
php artisan db:seed --class=DemoSeeder
```

## Tests

```bash
php artisan test
```

## Langues

L'interface existe en français et en arabe. Le choix se fait avec le lien « Français · العربية » (menu de gauche, ou en haut de la page de connexion) et reste mémorisé pendant la session.

- Les traductions arabes sont dans `lang/ar.json` (la clé est le texte français) et les messages d'erreur dans `lang/ar/validation.php`.
- Pour un nouveau texte : écrire `{{ __('Texte en français') }}` dans la vue puis ajouter la ligne `"Texte en français": "النص بالعربية"` dans `lang/ar.json`.

## Partager un lien de test (tunnel Cloudflare)

Pour qu'une autre personne essaie l'application depuis Internet sans hébergement :

```bash
php artisan serve --host=127.0.0.1 --port=8020
cloudflared tunnel --url http://127.0.0.1:8020
```

cloudflared affiche une adresse `https://….trycloudflare.com` à partager. Le lien ne marche que tant que l'ordinateur est allumé et que les deux commandes tournent ; l'adresse change à chaque redémarrage du tunnel. Pour un lien permanent, il faut un hébergement en ligne.

## Version en ligne gratuite (Cloudflare)

Le dossier `cloudflare/` contient la même application réécrite pour Cloudflare Workers + D1 (offre gratuite, en ligne même PC éteint). Voir `cloudflare/README.md`.
