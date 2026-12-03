<?php

namespace Tests\Feature;

use App\Models\Production;
use App\Models\Produit;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;

class ProductionTest extends TestCase
{
    use RefreshDatabase;

    private Produit $baguette;
    private Produit $croissant;

    protected function setUp(): void
    {
        parent::setUp();
        Carbon::setTestNow('2026-12-03 18:00:00');
        $this->actingAs(User::factory()->create());
        $this->baguette = Produit::factory()->create(['nom' => 'Baguette', 'prix' => 10]);
        $this->croissant = Produit::factory()->create(['nom' => 'Croissant', 'prix' => 30]);
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    public function test_la_page_liste_les_produits_actifs(): void
    {
        Produit::factory()->create(['nom' => 'Ancien', 'actif' => false]);

        $this->get('/production')->assertOk()
            ->assertSee('Production du 03/12/2026')
            ->assertSee('Baguette')->assertSee('Croissant')
            ->assertDontSee('Ancien');
    }

    public function test_saisir_la_production_puis_les_invendus_et_pertes(): void
    {
        // Le matin
        $this->post('/production?date=2026-12-03', ['lignes' => [
            $this->baguette->id => ['quantite_prevue' => 100, 'quantite_produite' => 95],
            $this->croissant->id => ['quantite_prevue' => '', 'quantite_produite' => ''], // ligne vide : ignorée
        ]])->assertRedirect('/production?date=2026-12-03');

        $this->assertSame(1, Production::count());
        $prod = Production::sole();
        $this->assertSame('2026-12-03', $prod->date);
        $this->assertSame(95, $prod->quantite_produite);
        $this->assertNull($prod->invendus);

        // Ventes à la caisse dans la journée : 80 baguettes
        $this->post('/caisse', ['lignes' => [['produit_id' => $this->baguette->id, 'quantite' => 80]], 'mode_paiement' => 'especes']);

        // Le prix change dans la journée : la valeur des pertes garde le prix du matin
        $this->baguette->update(['prix' => 15]);

        // Le soir
        $this->post('/production?date=2026-12-03', ['lignes' => [
            $this->baguette->id => ['quantite_prevue' => 100, 'quantite_produite' => 95, 'invendus' => 10, 'pertes' => 3],
        ]]);

        $prod->refresh();
        $this->assertSame(10, $prod->invendus);
        $this->assertSame(3, $prod->pertes);
        $this->assertSame(30, $prod->valeur_pertes); // 3 × 10 MRU

        // 95 produits − 80 vendus − 10 invendus − 3 pertes = écart de 2
        $this->get('/production?date=2026-12-03')->assertOk()
            ->assertSeeInOrder(['Vendu (caisse)', '80'], false)
            ->assertSee('30 MRU')
            ->assertSee('+2');
    }

    public function test_vider_une_ligne_supprime_la_saisie(): void
    {
        $this->post('/production', ['lignes' => [$this->baguette->id => ['quantite_produite' => 50]]]);
        $this->assertSame(1, Production::count());

        $this->post('/production', ['lignes' => [$this->baguette->id => ['quantite_produite' => '']]]);
        $this->assertSame(0, Production::count());
    }

    public function test_quantites_invalides_et_date_future_refusees(): void
    {
        $this->post('/production', ['lignes' => [$this->baguette->id => ['quantite_produite' => -4]]])
            ->assertSessionHasErrors('lignes.'.$this->baguette->id.'.quantite_produite');

        $this->get('/production?date=2026-12-10')->assertSessionHasErrors('date');
        $this->assertSame(0, Production::count());
    }

    public function test_le_tableau_de_bord_affiche_production_et_pertes(): void
    {
        $this->post('/production', ['lignes' => [
            $this->baguette->id => ['quantite_produite' => 95, 'invendus' => 10, 'pertes' => 3],
            $this->croissant->id => ['quantite_produite' => 40, 'invendus' => 5, 'pertes' => 5],
        ]]);
        // Perte d'un autre mois : non comptée
        Production::create(['date' => '2026-11-20', 'produit_id' => $this->croissant->id, 'nom' => 'Croissant',
            'prix_unitaire' => 30, 'quantite_produite' => 10, 'pertes' => 10]);

        $this->get('/')->assertOk()
            ->assertSeeInOrder(['Pièces produites', '135', 'Invendus', '15', 'Pertes', '180 MRU'], false)
            ->assertSee('Pertes du mois : 180 MRU')
            ->assertSeeInOrder(['Croissant', '150 MRU', 'Baguette', '30 MRU'], false);
    }
}
