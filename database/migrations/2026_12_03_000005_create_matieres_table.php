<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Matières premières : farine, sucre, levure, beurre, gaz…
        Schema::create('matieres', function (Blueprint $table) {
            $table->id();
            $table->string('nom')->unique();
            $table->string('unite', 20); // kg, L, sac, bouteille…
            $table->decimal('stock', 12, 3)->default(0);
            $table->decimal('seuil_alerte', 12, 3)->nullable();
            $table->timestamps();
        });

        // Chaque entrée, sortie ou inventaire modifie le stock
        Schema::create('mouvements_stock', function (Blueprint $table) {
            $table->id();
            $table->foreignId('matiere_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('type', 12); // entree, sortie, inventaire
            $table->decimal('quantite', 12, 3); // variation : + pour une entrée, − pour une sortie
            $table->decimal('stock_apres', 12, 3);
            $table->string('note')->nullable();
            $table->timestamps();

            $table->index(['matiere_id', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('mouvements_stock');
        Schema::dropIfExists('matieres');
    }
};
