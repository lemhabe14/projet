<?php

namespace Tests\Feature;

use App\Models\Matiere;
use App\Models\MouvementStock;
use App\Models\Produit;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;

/**
 * Recettes : un produit utilise des matières du stock, retirées à chaque production enregistrée.
 */
class RecetteTest extends TestCase
{
    use RefreshDatabase;

    private Matiere $farine;
    private Matiere $sel;
    private Produit $baguette;

    protected function setUp(): void
    {
        parent::setUp();
        Carbon::setTestNow('2026-12-03 08:00:00');
        $this->actingAs(User::factory()->create());
        $this->farine = Matiere::create(['nom' => 'Farine', 'unite' => 'kg', 'stock' => 50]);
        $this->sel = Matiere::create(['nom' => 'Sel', 'unite' => 'kg', 'stock' => 2]);
        $this->baguette = Produit::factory()->create(['nom' => 'Baguette', 'prix' => 10]);
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    private function recetteBaguette(): void
    {
        $this->put("/produits/{$this->baguette->id}", [
            'nom' => 'Baguette', 'prix' => 10, 'actif' => 1,
            'recette' => [
                ['matiere_id' => $this->farine->id, 'quantite' => '0.25'],
                ['matiere_id' => $this->sel->id, 'quantite' => '0.005'],
                ['matiere_id' => '', 'quantite' => ''], // ligne vide : ignorée
            ],
        ])->assertRedirect('/produits')->assertSessionHasNoErrors();
    }

    private function produire(int $quantite, ?string $date = '2026-12-03'): \Illuminate\Testing\TestResponse
    {
        return $this->post("/production?date=$date", ['lignes' => [
            $this->baguette->id => ['quantite_produite' => $quantite === 0 ? '' : $quantite],
        ]]);
    }

    public function test_enregistrer_la_recette_d_un_produit(): void
    {
        $this->recetteBaguette();

        $recette = $this->baguette->recette()->orderBy('matiere_id')->get();
        $this->assertCount(2, $recette);
        $this->assertSame(0.25, $recette[0]->quantite);
        $this->assertSame(0.005, $recette[1]->quantite);

        $this->get("/produits/{$this->baguette->id}/edit")->assertOk()->assertSee('Recette (pour 1 pièce)')->assertSee('0.25');
        $this->get('/produits')->assertSee('2 matière(s)');
        $this->get("/stock/{$this->farine->id}")->assertSee('Utilisée dans les recettes')->assertSee('Baguette');

        // Modifier la recette remplace l'ancienne
        $this->put("/produits/{$this->baguette->id}", [
            'nom' => 'Baguette', 'prix' => 10, 'recette' => [['matiere_id' => $this->farine->id, 'quantite' => '0.3']],
        ]);
        $this->assertSame(0.3, $this->baguette->recette()->sole()->quantite);
    }

    public function test_recette_invalide_refusee(): void
    {
        $this->put("/produits/{$this->baguette->id}", [
            'nom' => 'Baguette', 'prix' => 10,
            'recette' => [['matiere_id' => $this->farine->id, 'quantite' => '']],
        ])->assertSessionHasErrors('recette.0.quantite');

        $this->put("/produits/{$this->baguette->id}", [
            'nom' => 'Baguette', 'prix' => 10,
            'recette' => [
                ['matiere_id' => $this->farine->id, 'quantite' => '1'],
                ['matiere_id' => $this->farine->id, 'quantite' => '2'],
            ],
        ])->assertSessionHasErrors('recette.1.matiere_id');

        $this->assertSame(0, $this->baguette->recette()->count());
    }

    public function test_la_production_retire_les_matieres_du_stock(): void
    {
        $this->recetteBaguette();

        // 100 baguettes : 25 kg de farine et 0,5 kg de sel
        $this->produire(100)->assertSessionHas('succes', fn ($m) => str_contains($m, 'Farine -25 kg'));
        $this->assertSame(25.0, $this->farine->fresh()->stock);
        $this->assertSame(1.5, $this->sel->fresh()->stock);

        $mouvement = $this->farine->mouvements()->first();
        $this->assertSame('production', $mouvement->type);
        $this->assertSame(-25.0, $mouvement->quantite);
        $this->assertSame('Production du 03/12/2026 : 100 × Baguette', $mouvement->note);
        $this->get("/stock/{$this->farine->id}")->assertSee('Production du 03/12/2026');

        // Enregistrer à nouveau sans changement : rien ne bouge
        $this->produire(100);
        $this->assertSame(25.0, $this->farine->fresh()->stock);
        $this->assertSame(2, MouvementStock::where('type', 'production')->count());

        // Correction à 80 : seule la différence revient dans le stock
        $this->produire(80);
        $this->assertSame(30.0, $this->farine->fresh()->stock);
        $this->assertSame(-20.0, (float) MouvementStock::where('matiere_id', $this->farine->id)->where('type', 'production')->sum('quantite'));

        // Ligne vidée : tout revient dans le stock
        $this->produire(0);
        $this->assertSame(50.0, $this->farine->fresh()->stock);
        $this->assertSame(2.0, $this->sel->fresh()->stock);
    }

    public function test_un_produit_sans_recette_ne_touche_pas_le_stock(): void
    {
        $this->produire(100)->assertSessionHas('succes', 'Production du 03/12/2026 enregistrée.');
        $this->assertSame(50.0, $this->farine->fresh()->stock);
        $this->assertSame(0, MouvementStock::count());
    }

    public function test_stock_insuffisant_la_production_est_quand_meme_enregistree(): void
    {
        $this->recetteBaguette();

        // 300 baguettes = 75 kg de farine, il n'y en a que 50
        $this->produire(300)->assertSessionHas('erreur', fn ($m) => str_contains($m, 'Stock négatif pour Farine'));
        $this->assertSame(-25.0, $this->farine->fresh()->stock);
        $this->assertSame('epuise', $this->farine->fresh()->etat);

        // L'inventaire corrige le stock
        $this->post("/stock/{$this->farine->id}/mouvements", ['type' => 'inventaire', 'quantite' => 10]);
        $this->assertSame(10.0, $this->farine->fresh()->stock);
    }

    public function test_le_type_production_ne_se_saisit_pas_a_la_main(): void
    {
        $this->post("/stock/{$this->farine->id}/mouvements", ['type' => 'production', 'quantite' => 5])
            ->assertSessionHasErrors('type');
    }

    public function test_supprimer_une_matiere_retire_la_ligne_de_recette(): void
    {
        $this->recetteBaguette();
        $this->delete("/stock/{$this->sel->id}");

        $this->assertSame([$this->farine->id], $this->baguette->recette()->pluck('matiere_id')->all());
        $this->produire(10);
        $this->assertSame(47.5, $this->farine->fresh()->stock);
    }
}
