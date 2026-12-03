<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    /**
     * Crée le premier utilisateur. Change ADMIN_EMAIL / ADMIN_PASSWORD dans .env
     * avant de mettre l'application en production.
     */
    public function run(): void
    {
        User::updateOrCreate(
            ['email' => env('ADMIN_EMAIL', 'admin@boulangerie.local')],
            [
                'name' => 'Gérant',
                'password' => env('ADMIN_PASSWORD', 'password'),
            ],
        );
    }
}
