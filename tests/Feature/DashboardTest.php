<?php

namespace Tests\Feature;

use App\Models\Produit;
use App\Models\User;
use App\Models\Vente;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;

class DashboardTest extends TestCase
{
    use RefreshDatabase;

    public function test_tableau_de_bord_vide(): void
    {
        $this->actingAs(User::factory()->create())
            ->get('/')
            ->assertOk()
            ->assertSee('Tableau de bord')
            ->assertSee('ajoutez vos produits')
            ->assertSee('Aucune vente aujourd');
    }

    public function test_chiffres_du_jour_meilleures_ventes_et_paiements(): void
    {
        Carbon::setTestNow('2026-12-03 10:00:00'); // un jeudi
        $this->actingAs(User::factory()->create());

        $pain = Produit::factory()->create(['nom' => 'Baguette', 'prix' => 10]);
        $gateau = Produit::factory()->create(['nom' => 'Gâteau chocolat', 'prix' => 1500]);

        $this->post('/caisse', ['lignes' => [['produit_id' => $pain->id, 'quantite' => 20]], 'mode_paiement' => 'especes']);
        $this->post('/caisse', ['lignes' => [['produit_id' => $gateau->id, 'quantite' => 1]], 'mode_paiement' => 'bankily']);

        // Une vente d'hier (même semaine, même mois)
        $hier = Vente::create(['total' => 300, 'mode_paiement' => 'especes', 'montant_recu' => 300]);
        $hier->forceFill(['created_at' => '2026-12-02 09:00:00'])->save();

        // Une vente du mois dernier : hors semaine et hors mois
        $ancienne = Vente::create(['total' => 9999, 'mode_paiement' => 'especes', 'montant_recu' => 9999]);
        $ancienne->forceFill(['created_at' => '2026-11-15 09:00:00'])->save();

        $this->get('/')->assertOk()
            ->assertSeeInOrder(["Chiffre d'affaires aujourd'hui", '1 700 MRU'], false)
            ->assertSee('+467 %')                                   // 1700 vs 300
            ->assertSeeInOrder(['Ventes aujourd', '2', 'Panier moyen : 850 MRU'], false)
            ->assertSeeInOrder(['Cette semaine', '2 000 MRU'], false)
            ->assertSeeInOrder(['Ce mois', '2 000 MRU'], false)
            ->assertSeeInOrder(['Meilleures ventes', 'Baguette', 'Gâteau chocolat'], false)
            ->assertSeeInOrder(['par mode de paiement', 'Espèces', '200 MRU', 'Bankily', '1 500 MRU'], false);

        Carbon::setTestNow();
    }
}
