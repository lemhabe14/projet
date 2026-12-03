<?php

namespace Tests\Feature;

use App\Models\Commande;
use App\Models\Produit;
use App\Models\User;
use App\Models\Vente;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;

class CommandeTest extends TestCase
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

    private function commander(array $extra = []): ?Commande
    {
        $this->post('/commandes', array_merge([
            'client' => 'Amina',
            'telephone' => '36 00 00 00',
            'date_retrait' => '2026-12-04',
            'heure_retrait' => '16:30',
            'description' => 'Gâteau chocolat 20 parts',
            'prix' => '2500',
            'acompte' => '1000',
            'mode_paiement' => 'bankily',
        ], $extra));

        return Commande::latest('id')->first();
    }

    public function test_commande_avec_acompte_encaisse_dans_la_caisse(): void
    {
        $commande = $this->commander();

        $this->assertSame('a_preparer', $commande->statut);
        $this->assertSame(1000, $commande->paye);
        $this->assertSame(1500, $commande->reste);

        $acompte = Vente::sole();
        $this->assertSame($commande->id, $acompte->commande_id);
        $this->assertSame('bankily', $acompte->mode_paiement);
        $this->assertStringContainsString('Acompte commande n° '.$commande->id, $acompte->lignes()->sole()->nom);

        // L'acompte compte dans les ventes du jour (clôture de caisse)
        $this->get('/ventes')->assertSee('1 000 MRU')->assertSee('Bankily');

        $this->get("/commandes/{$commande->id}")->assertOk()
            ->assertSee('Gâteau chocolat 20 parts')
            ->assertSee('Demain')
            ->assertSee('1 500 MRU');
    }

    public function test_preparer_puis_retrait_encaisse_le_solde(): void
    {
        $commande = $this->commander();

        $this->post("/commandes/{$commande->id}/prete")->assertSessionHas('succes');
        $this->assertSame('prete', $commande->fresh()->statut);

        $this->post("/commandes/{$commande->id}/retrait", ['mode_paiement' => 'especes'])->assertSessionHas('succes');

        $commande->refresh();
        $this->assertSame('retiree', $commande->statut);
        $this->assertSame(0, $commande->reste);
        $this->assertSame(2, Vente::count());
        $this->assertSame(1500, Vente::latest('id')->first()->total);

        // Une commande retirée ne peut plus être modifiée ni retirée à nouveau
        $this->post("/commandes/{$commande->id}/retrait", ['mode_paiement' => 'especes'])->assertSessionHas('erreur');
        $this->get("/commandes/{$commande->id}/edit")->assertRedirect("/commandes/{$commande->id}");
        $this->assertSame(2, Vente::count());
    }

    public function test_sans_acompte_et_annulation(): void
    {
        $commande = $this->commander(['acompte' => '', 'mode_paiement' => '']);
        $this->assertSame(0, Vente::count());
        $this->assertSame(2500, $commande->reste);

        $this->post("/commandes/{$commande->id}/annuler")->assertSessionHas('succes');
        $this->assertSame('annulee', $commande->fresh()->statut);

        $this->get('/commandes')->assertDontSee('Amina');
        $this->get('/commandes?vue=annulee')->assertSee('Amina');
    }

    public function test_validations(): void
    {
        $this->commander(['acompte' => '3000']);
        $this->assertSame(0, Commande::count(), 'acompte plus grand que le prix');

        $this->commander(['date_retrait' => '2026-12-01']);
        $this->assertSame(0, Commande::count(), 'date passée');

        $this->commander(['mode_paiement' => '']);
        $this->assertSame(0, Commande::count(), 'acompte sans mode de paiement');
    }

    public function test_modifier_sans_descendre_sous_le_paye(): void
    {
        $commande = $this->commander();
        $donnees = ['client' => 'Amina S.', 'date_retrait' => '2026-12-05', 'description' => 'Gâteau fraise', 'prix' => 3000];

        $this->put("/commandes/{$commande->id}", $donnees)->assertRedirect("/commandes/{$commande->id}");
        $commande->refresh();
        $this->assertSame('Amina S.', $commande->client);
        $this->assertSame(2000, $commande->reste);

        $this->put("/commandes/{$commande->id}", ['prix' => 500] + $donnees)->assertSessionHasErrors('prix');
    }

    public function test_tableau_de_bord_commandes_et_meilleures_ventes_sans_acomptes(): void
    {
        $this->commander(); // demain
        $this->commander(['client' => 'Moussa', 'date_retrait' => '2026-12-20', 'acompte' => '0']); // plus tard
        $enRetard = Commande::create(['client' => 'Fatima', 'date_retrait' => '2026-12-01', 'description' => 'Tarte', 'prix' => 800]);

        $pain = Produit::factory()->create(['nom' => 'Baguette', 'prix' => 10]);
        $this->post('/caisse', ['lignes' => [['produit_id' => $pain->id, 'quantite' => 3]], 'mode_paiement' => 'especes']);

        $this->get('/')->assertOk()
            ->assertSeeInOrder(['Commandes à retirer', 'En retard', 'Fatima', 'Demain', 'Amina'], false)
            ->assertDontSee('Moussa')
            ->assertSeeInOrder(['Meilleures ventes', 'Baguette'], false)
            ->assertDontSee('Acompte commande');

        $this->assertSame('En retard', $enRetard->quand);
    }
}
