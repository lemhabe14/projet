<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('productions', function (Blueprint $table) {
            $table->id();
            $table->string('date', 10); // AAAA-MM-JJ
            $table->foreignId('produit_id')->nullable()->constrained()->nullOnDelete();
            $table->string('nom'); // copie du nom du produit
            $table->unsignedInteger('prix_unitaire'); // copie du prix, pour chiffrer les pertes
            $table->unsignedInteger('quantite_prevue')->nullable();
            $table->unsignedInteger('quantite_produite')->default(0);
            $table->unsignedInteger('invendus')->nullable(); // restés en fin de journée
            $table->unsignedInteger('pertes')->nullable();   // jetés ou abîmés
            $table->timestamps();

            $table->unique(['date', 'produit_id']);
            $table->index('date');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('productions');
    }
};
