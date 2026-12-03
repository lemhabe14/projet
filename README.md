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
