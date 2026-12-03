<?php

namespace Database\Seeders;

use App\Models\Categorie;
use App\Models\Produit;
use Illuminate\Database\Seeder;

/**
 * Exemples de produits pour essayer l'application :
 * php artisan db:seed --class=DemoSeeder
 * Les prix sont des exemples, à remplacer par les vrais.
 */
class DemoSeeder extends Seeder
{
    public function run(): void
    {
        $catalogue = [
            'Pains' => ['Baguette' => 10, 'Pain de mie' => 60, 'Pain complet' => 20],
            'Viennoiseries' => ['Croissant' => 30, 'Pain au chocolat' => 35, 'Pain aux raisins' => 35],
            'Gâteaux' => ['Gâteau au chocolat' => 1500, 'Tarte aux fruits' => 1200, 'Part de cake' => 50],
            'Boissons' => ['Eau 1,5 L' => 30, 'Jus' => 50],
        ];

        foreach ($catalogue as $nomCategorie => $produits) {
            $categorie = Categorie::firstOrCreate(['nom' => $nomCategorie]);

            foreach ($produits as $nom => $prix) {
                Produit::firstOrCreate(
                    ['nom' => $nom],
                    ['categorie_id' => $categorie->id, 'prix' => $prix, 'actif' => true],
                );
            }
        }
    }
}
