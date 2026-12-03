<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class MouvementStock extends Model
{
    public const TYPES = [
        'entree' => 'Entrée',
        'sortie' => 'Sortie',
        'inventaire' => 'Inventaire',
        'production' => 'Production',
    ];

    protected $table = 'mouvements_stock';

    protected $fillable = ['user_id', 'type', 'quantite', 'stock_apres', 'note', 'production_id'];

    protected function casts(): array
    {
        return [
            'quantite' => 'float',
            'stock_apres' => 'float',
        ];
    }

    public function matiere(): BelongsTo
    {
        return $this->belongsTo(Matiere::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function getTypeLibelleAttribute(): string
    {
        return __(self::TYPES[$this->type] ?? $this->type);
    }
}
