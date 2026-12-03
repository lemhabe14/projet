<?php

use App\Http\Controllers\AchatController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\CaisseController;
use App\Http\Controllers\CategorieController;
use App\Http\Controllers\CommandeController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\DepenseController;
use App\Http\Controllers\FournisseurController;
use App\Http\Controllers\MatiereController;
use App\Http\Controllers\ProductionController;
use App\Http\Controllers\ProduitController;
use App\Http\Controllers\VenteController;
use Illuminate\Support\Facades\Route;

// Choix de la langue (accessible aussi avant la connexion)
Route::get('/langue/{langue}', function (string $langue) {
    abort_unless(array_key_exists($langue, \App\Http\Middleware\DefinirLangue::LANGUES), 404);
    session(['langue' => $langue]);

    return back();
})->name('langue');

Route::middleware('guest')->group(function () {
    Route::get('/login', [AuthController::class, 'showLogin'])->name('login');
    Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:5,1');
});

Route::middleware('auth')->group(function () {
    Route::get('/', DashboardController::class)->name('dashboard');
    Route::post('/logout', [AuthController::class, 'logout'])->name('logout');

    // Caisse
    Route::get('/caisse', [CaisseController::class, 'index'])->name('caisse');
    Route::post('/caisse', [CaisseController::class, 'store'])->name('caisse.store');

    // Ventes (historique, ticket, clôture du jour)
    Route::get('/ventes', [VenteController::class, 'index'])->name('ventes.index');
    Route::get('/ventes/{vente}', [VenteController::class, 'show'])->name('ventes.show');
    Route::delete('/ventes/{vente}', [VenteController::class, 'destroy'])->name('ventes.destroy');

    // Production du jour
    Route::get('/production', [ProductionController::class, 'index'])->name('production.index');
    Route::post('/production', [ProductionController::class, 'store'])->name('production.store');

    // Stock des matières premières
    Route::resource('stock', MatiereController::class)->parameters(['stock' => 'matiere']);
    Route::post('/stock/{matiere}/mouvements', [MatiereController::class, 'mouvement'])->name('stock.mouvement');

    // Commandes clients
    Route::resource('commandes', CommandeController::class)->except('destroy');
    Route::post('/commandes/{commande}/prete', [CommandeController::class, 'prete'])->name('commandes.prete');
    Route::post('/commandes/{commande}/retrait', [CommandeController::class, 'retrait'])->name('commandes.retrait');
    Route::post('/commandes/{commande}/annuler', [CommandeController::class, 'annuler'])->name('commandes.annuler');

    // Achats et fournisseurs
    Route::resource('achats', AchatController::class)->only(['index', 'create', 'store', 'show', 'destroy']);
    Route::post('/achats/{achat}/paiements', [AchatController::class, 'payer'])->name('achats.payer');
    Route::resource('fournisseurs', FournisseurController::class)->only(['index', 'store', 'edit', 'update', 'destroy']);

    // Dépenses
    Route::resource('depenses', DepenseController::class)->only(['index', 'store', 'destroy']);

    // Catalogue
    Route::resource('produits', ProduitController::class)->except('show');
    Route::resource('categories', CategorieController::class)
        ->only(['index', 'store', 'update', 'destroy'])
        ->parameters(['categories' => 'categorie']);
});
