<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class LangueTest extends TestCase
{
    use RefreshDatabase;

    public function test_le_francais_est_la_langue_par_defaut(): void
    {
        $this->actingAs(User::factory()->create())
            ->get('/')
            ->assertOk()
            ->assertSee('dir="ltr"', false)
            ->assertSee('Tableau de bord');
    }

    public function test_on_peut_passer_en_arabe_de_droite_a_gauche(): void
    {
        $this->actingAs(User::factory()->create());

        $this->from('/')->get('/langue/ar')->assertRedirect('/');

        $this->get('/')
            ->assertOk()
            ->assertSee('lang="ar" dir="rtl"', false)
            ->assertSee('لوحة القيادة')
            ->assertSee('أوقية');

        $this->get('/caisse')->assertOk()->assertSee('الصندوق');
    }

    public function test_les_erreurs_de_saisie_sont_traduites(): void
    {
        $this->actingAs(User::factory()->create())->withSession(['langue' => 'ar']);

        $this->from('/depenses')->post('/depenses', [])
            ->assertSessionHasErrors(['montant' => 'حقل المبلغ مطلوب.']);

        $this->withSession(['langue' => 'fr'])->from('/depenses')->post('/depenses', [])
            ->assertSessionHasErrors(['montant' => 'Le champ montant est obligatoire.']);
    }

    public function test_une_langue_inconnue_est_refusee(): void
    {
        $this->get('/langue/xx')->assertNotFound();
    }
}
