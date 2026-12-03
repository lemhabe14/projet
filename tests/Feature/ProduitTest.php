<?php

namespace Tests\Feature;

use App\Models\Categorie;
use App\Models\Produit;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ProduitTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->actingAs(User::factory()->create());
    }

    public function test_ajouter_modifier_et_supprimer_un_produit(): void
    {
        $categorie = Categorie::create(['nom' => 'Pains']);

        $this->post('/produits', ['nom' => 'Baguette', 'categorie_id' => $categorie->id, 'prix' => 10, 'actif' => '1'])
            ->assertRedirect('/produits');
        $produit = Produit::firstWhere('nom', 'Baguette');
        $this->assertSame(10, $produit->prix);
        $this->assertTrue($produit->actif);

        $this->get('/produits')->assertOk()->assertSee('Baguette')->assertSee('10 MRU');

        $this->put("/produits/{$produit->id}", ['nom' => 'Baguette', 'prix' => 12])
            ->assertRedirect('/produits');
        $produit->refresh();
        $this->assertSame(12, $produit->prix);
        $this->assertFalse($produit->actif, 'case décochée = inactif');

        $this->delete("/produits/{$produit->id}")->assertRedirect('/produits');
        $this->assertModelMissing($produit);
    }

    public function test_le_prix_est_obligatoire_et_positif(): void
    {
        $this->post('/produits', ['nom' => 'Croissant', 'prix' => -5])->assertSessionHasErrors('prix');
        $this->post('/produits', ['nom' => 'Croissant'])->assertSessionHasErrors('prix');
    }

    public function test_categories(): void
    {
        $this->post('/categories', ['nom' => 'Gâteaux'])->assertRedirect();
        $categorie = Categorie::firstWhere('nom', 'Gâteaux');
        $this->post('/categories', ['nom' => 'Gâteaux'])->assertSessionHasErrors('nom');

        $this->put("/categories/{$categorie->id}", ['nom' => 'Pâtisseries'])->assertRedirect();
        $this->assertSame('Pâtisseries', $categorie->fresh()->nom);

        $produit = Produit::factory()->create(['categorie_id' => $categorie->id]);
        $this->delete("/categories/{$categorie->id}")->assertRedirect();
        $this->assertModelMissing($categorie);
        $this->assertNull($produit->fresh()->categorie_id, 'le produit reste, sans catégorie');
    }
}
