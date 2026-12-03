<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('ventes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->unsignedInteger('total');
            $table->string('mode_paiement'); // especes, bankily, masrvi, sedad
            $table->unsignedInteger('montant_recu')->nullable(); // espèces seulement
            $table->timestamps();

            $table->index('created_at');
        });

        Schema::create('vente_lignes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('vente_id')->constrained()->cascadeOnDelete();
            $table->foreignId('produit_id')->nullable()->constrained()->nullOnDelete();
            $table->string('nom'); // copie du nom au moment de la vente
            $table->unsignedInteger('prix_unitaire');
            $table->unsignedInteger('quantite');
            $table->unsignedInteger('total');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('vente_lignes');
        Schema::dropIfExists('ventes');
    }
};
