<?php

namespace Tests\Feature;

use App\Models\Matiere;
use App\Models\MouvementStock;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class StockTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->actingAs(User::factory()->create());
    }

    private function farine(float $stock = 100, ?float $seuil = 50): Matiere
    {
        $this->post('/stock', ['nom' => 'Farine', 'unite' => 'kg', 'stock_initial' => $stock, 'seuil_alerte' => $seuil]);

        return Matiere::firstWhere('nom', 'Farine');
    }

    public function test_ajouter_une_matiere_avec_stock_de_depart(): void
    {
        $this->post('/stock', ['nom' => 'Farine', 'unite' => 'kg', 'stock_initial' => '100', 'seuil_alerte' => '50'])
            ->assertRedirect('/stock');

        $farine = Matiere::sole();
        $this->assertSame(100.0, $farine->stock);
        $this->assertSame(50.0, $farine->seuil_alerte);
        $this->assertSame('inventaire', $farine->mouvements()->sole()->type);

        $this->get('/stock')->assertOk()->assertSee('Farine')->assertSee('100')->assertSee('OK');
        $this->post('/stock', ['nom' => 'Farine', 'unite' => 'kg'])->assertSessionHasErrors('nom');
    }

    public function test_entrees_et_sorties_mettent_a_jour_le_stock(): void
    {
        $farine = $this->farine(100);

        $this->post("/stock/{$farine->id}/mouvements", ['type' => 'sortie', 'quantite' => '25.5'])
            ->assertSessionHas('succes');
        $this->post("/stock/{$farine->id}/mouvements", ['type' => 'entree', 'quantite' => '50', 'note' => 'Livraison']);

        $this->assertSame(124.5, $farine->fresh()->stock);
        $this->assertSame([50.0, -25.5, 100.0], $farine->mouvements()->pluck('quantite')->all());

        $this->get("/stock/{$farine->id}")->assertOk()
            ->assertSee('124,5 kg')
            ->assertSee('-25,5 kg')
            ->assertSee('Livraison');
    }

    public function test_sortie_plus_grande_que_le_stock_refusee(): void
    {
        $farine = $this->farine(10);

        $this->post("/stock/{$farine->id}/mouvements", ['type' => 'sortie', 'quantite' => 12])
            ->assertSessionHasErrors('quantite');
        $this->post("/stock/{$farine->id}/mouvements", ['type' => 'sortie', 'quantite' => 0])
            ->assertSessionHasErrors('quantite');

        $this->assertSame(10.0, $farine->fresh()->stock);
        $this->assertSame(1, MouvementStock::count());
    }

    public function test_inventaire_corrige_le_stock(): void
    {
        $farine = $this->farine(100);

        $this->post("/stock/{$farine->id}/mouvements", ['type' => 'inventaire', 'quantite' => 92]);

        $farine->refresh();
        $this->assertSame(92.0, $farine->stock);
        $this->assertSame(-8.0, $farine->mouvements()->first()->quantite);
    }

    public function test_alerte_stock_bas_sur_le_tableau_de_bord(): void
    {
        $farine = $this->farine(100, 50);
        $this->post('/stock', ['nom' => 'Levure', 'unite' => 'paquet', 'stock_initial' => 0]);
        $this->post('/stock', ['nom' => 'Sucre', 'unite' => 'kg', 'stock_initial' => 30, 'seuil_alerte' => 10]);

        // Farine au-dessus du seuil, levure épuisée
        $this->get('/')->assertSee('Stock bas')->assertSee('Levure')->assertSee('épuisé')->assertDontSee('Farine (');

        // La farine passe sous le seuil
        $this->post("/stock/{$farine->id}/mouvements", ['type' => 'sortie', 'quantite' => 60]);
        $this->get('/')->assertSee('Farine')->assertSee('40 kg restant')->assertDontSee('Sucre');

        $this->get('/stock')->assertSee('2 à racheter');
    }

    public function test_modifier_et_supprimer_une_matiere(): void
    {
        $farine = $this->farine(100);

        $this->put("/stock/{$farine->id}", ['nom' => 'Farine T55', 'unite' => 'sac', 'seuil_alerte' => ''])
            ->assertRedirect("/stock/{$farine->id}");
        $farine->refresh();
        $this->assertSame('Farine T55', $farine->nom);
        $this->assertNull($farine->seuil_alerte);
        $this->assertSame(100.0, $farine->stock, 'modifier ne touche pas au stock');

        $this->delete("/stock/{$farine->id}")->assertRedirect('/stock');
        $this->assertSame(0, Matiere::count());
        $this->assertSame(0, MouvementStock::count());
    }
}
