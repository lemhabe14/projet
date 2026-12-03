<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Recette d'un produit : les matières nécessaires pour fabriquer 1 pièce
        Schema::create('recettes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('produit_id')->constrained()->cascadeOnDelete();
            $table->foreignId('matiere_id')->constrained('matieres')->cascadeOnDelete();
            $table->decimal('quantite', 12, 3); // dans l'unité de la matière (kg, L…)
            $table->timestamps();

            $table->unique(['produit_id', 'matiere_id']);
        });

        // Les sorties dues à la production gardent la ligne de production concernée
        Schema::table('mouvements_stock', function (Blueprint $table) {
            $table->unsignedBigInteger('production_id')->nullable()->index();
        });
    }

    public function down(): void
    {
        Schema::table('mouvements_stock', function (Blueprint $table) {
            $table->dropIndex(['production_id']);
            $table->dropColumn('production_id');
        });
        Schema::dropIfExists('recettes');
    }
};
