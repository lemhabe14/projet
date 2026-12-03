<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Une ligne de recette : quantité d'une matière pour fabriquer 1 pièce d'un produit.
 */
class Recette extends Model
{
    protected $fillable = ['matiere_id', 'quantite'];

    protected function casts(): array
    {
        return [
            'quantite' => 'float',
        ];
    }

    public function produit(): BelongsTo
    {
        return $this->belongsTo(Produit::class);
    }

    public function matiere(): BelongsTo
    {
        return $this->belongsTo(Matiere::class);
    }
}
