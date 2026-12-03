<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('fournisseurs', function (Blueprint $table) {
            $table->id();
            $table->string('nom')->unique();
            $table->string('telephone', 30)->nullable();
            $table->string('note')->nullable();
            $table->timestamps();
        });

        Schema::create('achats', function (Blueprint $table) {
            $table->id();
            $table->foreignId('fournisseur_id')->constrained()->restrictOnDelete();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('date', 10); // AAAA-MM-JJ
            $table->unsignedInteger('total'); // MRU
            $table->string('note')->nullable();
            $table->timestamps();

            $table->index('date');
        });

        Schema::create('achat_lignes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('achat_id')->constrained()->cascadeOnDelete();
            $table->foreignId('matiere_id')->nullable()->constrained()->nullOnDelete();
            $table->string('designation');
            $table->decimal('quantite', 12, 3)->nullable();
            $table->unsignedInteger('montant'); // MRU, prix de la ligne
            $table->timestamps();
        });

        // Paiements au fournisseur (un achat peut être payé en plusieurs fois)
        Schema::create('paiements_achat', function (Blueprint $table) {
            $table->id();
            $table->foreignId('achat_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('date', 10);
            $table->unsignedInteger('montant');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('paiements_achat');
        Schema::dropIfExists('achat_lignes');
        Schema::dropIfExists('achats');
        Schema::dropIfExists('fournisseurs');
    }
};
