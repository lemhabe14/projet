<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Production d'un produit pour une journée.
 * La date est gardée en texte « AAAA-MM-JJ » pour des recherches simples par jour.
 */
class Production extends Model
{
    protected $fillable = [
        'date', 'produit_id', 'nom', 'prix_unitaire',
        'quantite_prevue', 'quantite_produite', 'invendus', 'pertes',
    ];

    protected function casts(): array
    {
        return [
            'prix_unitaire' => 'integer',
            'quantite_prevue' => 'integer',
            'quantite_produite' => 'integer',
            'invendus' => 'integer',
            'pertes' => 'integer',
        ];
    }

    public function produit(): BelongsTo
    {
        return $this->belongsTo(Produit::class);
    }

    public function getValeurPertesAttribute(): int
    {
        return (int) $this->pertes * $this->prix_unitaire;
    }
}
