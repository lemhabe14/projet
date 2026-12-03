<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Gâteaux et autres produits sur commande
        Schema::create('commandes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('client');
            $table->string('telephone', 30)->nullable();
            $table->string('date_retrait', 10); // AAAA-MM-JJ
            $table->string('heure_retrait', 5)->nullable(); // HH:MM
            $table->text('description');
            $table->unsignedInteger('prix'); // MRU
            $table->string('statut', 12)->default('a_preparer'); // a_preparer, prete, retiree, annulee
            $table->timestamps();

            $table->index(['statut', 'date_retrait']);
        });

        // L'acompte et le solde sont encaissés comme des ventes : ils comptent dans la caisse
        Schema::table('ventes', function (Blueprint $table) {
            $table->foreignId('commande_id')->nullable()->after('user_id')->constrained()->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('ventes', function (Blueprint $table) {
            $table->dropConstrainedForeignId('commande_id');
        });
        Schema::dropIfExists('commandes');
    }
};
