<?php

namespace Tests\Feature;

use App\Models\Achat;
use App\Models\Depense;
use App\Models\Fournisseur;
use App\Models\Produit;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;

class DepenseTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Carbon::setTestNow('2026-12-03 10:00:00');
        $this->actingAs(User::factory()->create());
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    public function test_ajouter_et_lister_les_depenses_du_mois(): void
    {
        $this->post('/depenses', ['date' => '2026-12-01', 'categorie' => 'loyer', 'montant' => 15000])
            ->assertRedirect('/depenses?mois=2026-12');
        $this->post('/depenses', ['date' => '2026-12-02', 'categorie' => 'salaires', 'libelle' => 'Salaire de Mohamed', 'montant' => 8000]);
        $this->post('/depenses', ['date' => '2026-11-28', 'categorie' => 'electricite', 'montant' => 3000]); // mois dernier

        $this->get('/depenses')->assertOk()
            ->assertSee('Dépenses de décembre 2026')
            ->assertSeeInOrder(['Total du mois', '23 000 MRU'], false)
            ->assertSeeInOrder(['Par catégorie', 'Loyer', 'Salaires'], false)
            ->assertSee('Salaire de Mohamed')
            ->assertDontSee('Électricité</td>', false);

        $this->get('/depenses?mois=2026-11')->assertSee('3 000 MRU')->assertSee('Électricité');
    }

    public function test_validations(): void
    {
        $this->post('/depenses', ['date' => '2026-12-03', 'categorie' => 'autre', 'montant' => 500])
            ->assertSessionHasErrors('libelle');
        $this->post('/depenses', ['date' => '2026-12-03', 'categorie' => 'vacances', 'montant' => 500])
            ->assertSessionHasErrors('categorie');
        $this->post('/depenses', ['date' => '2026-12-05', 'categorie' => 'loyer', 'montant' => 500])
            ->assertSessionHasErrors('date');
        $this->post('/depenses', ['date' => '2026-12-03', 'categorie' => 'loyer', 'montant' => 0])
            ->assertSessionHasErrors('montant');

        $this->assertSame(0, Depense::count());
    }

    public function test_supprimer_une_depense(): void
    {
        $depense = Depense::create(['date' => '2026-12-01', 'categorie' => 'transport', 'montant' => 400]);

        $this->delete("/depenses/{$depense->id}")->assertRedirect('/depenses?mois=2026-12');
        $this->assertModelMissing($depense);
    }

    public function test_benefice_simple_du_mois(): void
    {
        $gateau = Produit::factory()->create(['prix' => 1500]);
        $this->post('/caisse', ['lignes' => [['produit_id' => $gateau->id, 'quantite' => 20]], 'mode_paiement' => 'especes']); // 30 000

        $moulin = Fournisseur::create(['nom' => 'Moulin']);
        Achat::create(['fournisseur_id' => $moulin->id, 'date' => '2026-12-02', 'total' => 9000]);
        Achat::create(['fournisseur_id' => $moulin->id, 'date' => '2026-11-30', 'total' => 99999]); // autre mois

        Depense::create(['date' => '2026-12-01', 'categorie' => 'loyer', 'montant' => 15000]);

        // 30 000 − 9 000 − 15 000 = 6 000
        $this->get('/')->assertOk()
            ->assertSeeInOrder(['Bénéfice simple de décembre 2026', '30 000 MRU', '9 000 MRU', '15 000 MRU', 'Bénéfice', '6 000 MRU'], false);

        // Une grosse dépense fait passer en perte
        Depense::create(['date' => '2026-12-03', 'categorie' => 'entretien', 'montant' => 10000]);
        $this->get('/')->assertSeeInOrder(['Perte', '▼ − 4 000 MRU'], false);
    }
}
