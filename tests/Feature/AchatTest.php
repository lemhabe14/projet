<?php

namespace Tests\Feature;

use App\Models\Achat;
use App\Models\Fournisseur;
use App\Models\Matiere;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;

class AchatTest extends TestCase
{
    use RefreshDatabase;

    private Matiere $farine;
    private Fournisseur $moulin;

    protected function setUp(): void
    {
        parent::setUp();
        Carbon::setTestNow('2026-12-03 10:00:00');
        $this->actingAs(User::factory()->create());
        $this->farine = Matiere::create(['nom' => 'Farine', 'unite' => 'kg', 'stock' => 20, 'seuil_alerte' => 50]);
        $this->moulin = Fournisseur::create(['nom' => 'Grand Moulin', 'telephone' => '22 00 00 00']);
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    private function acheter(array $extra = []): Achat
    {
        $this->post('/achats', array_merge([
            'fournisseur_id' => $this->moulin->id,
            'date' => '2026-12-03',
            'lignes' => [
                ['matiere_id' => $this->farine->id, 'quantite' => '100', 'montant' => '9000'],
                ['designation' => 'Sacs en papier', 'montant' => '1000'],
            ],
            'paye_maintenant' => '4000',
        ], $extra));

        return Achat::latest('id')->first();
    }

    public function test_un_achat_entre_en_stock_et_garde_le_reste_du(): void
    {
        $achat = $this->acheter();

        $this->assertSame(10000, $achat->total);
        $this->assertSame(4000, $achat->paye);
        $this->assertSame(6000, $achat->reste);
        $this->assertCount(2, $achat->lignes);

        // 20 kg + 100 kg achetés
        $this->farine->refresh();
        $this->assertSame(120.0, $this->farine->stock);
        $this->assertStringContainsString('Achat n° '.$achat->id, $this->farine->mouvements()->first()->note);

        $this->get("/achats/{$achat->id}")->assertOk()
            ->assertSee('Grand Moulin')
            ->assertSee('Sacs en papier')
            ->assertSee('6 000 MRU')
            ->assertSee('entré en stock');
    }

    public function test_payer_en_plusieurs_fois(): void
    {
        $achat = $this->acheter();

        $this->post("/achats/{$achat->id}/paiements", ['montant' => 7000, 'date' => '2026-12-03'])
            ->assertSessionHasErrors('montant'); // plus que le reste
        $this->post("/achats/{$achat->id}/paiements", ['montant' => 2500, 'date' => '2026-12-03'])
            ->assertSessionHas('succes');
        $this->post("/achats/{$achat->id}/paiements", ['montant' => 3500, 'date' => '2026-12-03']);

        $achat->refresh();
        $this->assertSame(0, $achat->reste);
        $this->assertSame(3, $achat->paiements()->count());

        $this->get('/achats?non_payes=1')->assertSee('Aucun achat à payer');
    }

    public function test_nouveau_fournisseur_depuis_le_formulaire_et_tout_a_credit(): void
    {
        $this->post('/achats', [
            'nouveau_fournisseur' => 'Gaz Nouakchott',
            'date' => '2026-12-02',
            'lignes' => [['designation' => 'Bouteille de gaz', 'quantite' => '2', 'montant' => '1200']],
        ])->assertRedirect();

        $gaz = Fournisseur::firstWhere('nom', 'Gaz Nouakchott');
        $this->assertNotNull($gaz);
        $achat = $gaz->achats()->sole();
        $this->assertSame(1200, $achat->reste);
        $this->assertSame(20.0, $this->farine->fresh()->stock, 'ligne sans matière : stock inchangé');
    }

    public function test_validations(): void
    {
        // pas de fournisseur
        $this->post('/achats', ['date' => '2026-12-03', 'lignes' => [['designation' => 'X', 'montant' => 10]]])
            ->assertSessionHasErrors('fournisseur_id');
        // matière sans quantité
        $this->post('/achats', ['fournisseur_id' => $this->moulin->id, 'date' => '2026-12-03',
            'lignes' => [['matiere_id' => $this->farine->id, 'montant' => 100]]])
            ->assertSessionHasErrors('lignes.0.quantite');
        // payé plus que le total
        $this->post('/achats', ['fournisseur_id' => $this->moulin->id, 'date' => '2026-12-03',
            'lignes' => [['designation' => 'X', 'montant' => 100]], 'paye_maintenant' => 200])
            ->assertSessionHasErrors('paye_maintenant');
        // date future
        $this->post('/achats', ['fournisseur_id' => $this->moulin->id, 'date' => '2026-12-09',
            'lignes' => [['designation' => 'X', 'montant' => 100]]])
            ->assertSessionHasErrors('date');

        $this->assertSame(0, Achat::count());
    }

    public function test_supprimer_un_achat_retire_le_stock(): void
    {
        $achat = $this->acheter();
        $this->assertSame(120.0, $this->farine->fresh()->stock);

        $this->delete("/achats/{$achat->id}")->assertRedirect('/achats');

        $this->assertSame(0, Achat::count());
        $this->assertSame(20.0, $this->farine->fresh()->stock);
    }

    public function test_suppression_refusee_si_la_farine_a_deja_ete_utilisee(): void
    {
        $achat = $this->acheter();
        $this->post("/stock/{$this->farine->id}/mouvements", ['type' => 'sortie', 'quantite' => 110]); // reste 10 kg

        $this->from("/achats/{$achat->id}")->delete("/achats/{$achat->id}")
            ->assertSessionHasErrors('quantite');

        $this->assertSame(1, Achat::count());
        $this->assertSame(10.0, $this->farine->fresh()->stock);
    }

    public function test_fournisseurs_et_tableau_de_bord(): void
    {
        $this->acheter(); // reste 6 000

        $this->get('/fournisseurs')->assertOk()
            ->assertSee('Grand Moulin')
            ->assertSee('6 000 MRU');

        $this->delete("/fournisseurs/{$this->moulin->id}")->assertSessionHas('erreur');
        $this->assertModelExists($this->moulin);

        $this->get('/')->assertOk()
            ->assertSeeInOrder(['Bénéfice simple', '− Achats', '10 000 MRU'], false)
            ->assertSeeInOrder(['À payer aux fournisseurs : 6 000 MRU', 'Grand Moulin'], false);
    }
}
