<?php

namespace Tests\Feature;

use App\Models\Produit;
use App\Models\User;
use App\Models\Vente;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CaisseTest extends TestCase
{
    use RefreshDatabase;

    private Produit $baguette;
    private Produit $croissant;

    protected function setUp(): void
    {
        parent::setUp();
        $this->actingAs(User::factory()->create());
        $this->baguette = Produit::factory()->create(['nom' => 'Baguette', 'prix' => 10]);
        $this->croissant = Produit::factory()->create(['nom' => 'Croissant', 'prix' => 30]);
    }

    public function test_la_caisse_affiche_seulement_les_produits_actifs(): void
    {
        Produit::factory()->create(['nom' => 'Ancien gâteau', 'actif' => false]);

        $this->get('/caisse')->assertOk()->assertSee('Baguette')->assertDontSee('Ancien gâteau');
    }

    public function test_une_vente_en_especes_calcule_le_total_et_la_monnaie(): void
    {
        $response = $this->post('/caisse', [
            'lignes' => [
                ['produit_id' => $this->baguette->id, 'quantite' => 3],
                ['produit_id' => $this->croissant->id, 'quantite' => 2],
                ['produit_id' => $this->baguette->id, 'quantite' => 1], // même produit : regroupé
            ],
            'mode_paiement' => 'especes',
            'montant_recu' => 200,
        ]);

        $vente = Vente::with('lignes')->sole();
        $response->assertRedirect("/ventes/{$vente->id}");
        $this->assertSame(100, $vente->total); // 4 × 10 + 2 × 30
        $this->assertSame(200, $vente->montant_recu);
        $this->assertSame(100, $vente->monnaie_rendue);
        $this->assertCount(2, $vente->lignes);
        $this->assertSame(4, $vente->lignes->firstWhere('nom', 'Baguette')->quantite);

        $this->get("/ventes/{$vente->id}")->assertOk()->assertSee('4 × Baguette')->assertSee('100 MRU');
    }

    public function test_le_prix_vient_de_la_base_et_pas_du_navigateur(): void
    {
        $this->post('/caisse', [
            'lignes' => [['produit_id' => $this->croissant->id, 'quantite' => 1, 'prix' => 1]],
            'mode_paiement' => 'bankily',
        ]);

        $vente = Vente::sole();
        $this->assertSame(30, $vente->total);
        $this->assertNull($vente->montant_recu, 'pas de montant reçu en mobile money');
    }

    public function test_montant_recu_insuffisant_refuse(): void
    {
        $this->post('/caisse', [
            'lignes' => [['produit_id' => $this->croissant->id, 'quantite' => 2]],
            'mode_paiement' => 'especes',
            'montant_recu' => 50,
        ])->assertSessionHasErrors('montant_recu');

        $this->assertSame(0, Vente::count());
    }

    public function test_panier_vide_ou_produit_inactif_refuse(): void
    {
        $this->post('/caisse', ['lignes' => [], 'mode_paiement' => 'especes'])->assertSessionHasErrors('lignes');

        $this->croissant->update(['actif' => false]);
        $this->post('/caisse', [
            'lignes' => [['produit_id' => $this->croissant->id, 'quantite' => 1]],
            'mode_paiement' => 'especes',
        ])->assertSessionHasErrors('lignes');

        $this->assertSame(0, Vente::count());
    }

    public function test_cloture_du_jour_et_annulation(): void
    {
        foreach (['especes' => 2, 'masrvi' => 1] as $mode => $quantite) {
            $this->post('/caisse', [
                'lignes' => [['produit_id' => $this->croissant->id, 'quantite' => $quantite]],
                'mode_paiement' => $mode,
            ]);
        }

        $this->get('/ventes')->assertOk()
            ->assertSee('90 MRU')  // total du jour
            ->assertSee('60 MRU')  // espèces
            ->assertSee('Masrvi');

        $vente = Vente::where('mode_paiement', 'masrvi')->sole();
        $this->delete("/ventes/{$vente->id}")->assertRedirect();
        $this->assertModelMissing($vente);
        $this->assertSame(1, Vente::count());
    }
}
