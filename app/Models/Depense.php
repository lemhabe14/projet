<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Dépenses de fonctionnement (hors achats de marchandises, qui sont dans Achats).
 */
class Depense extends Model
{
    public const CATEGORIES = [
        'loyer' => 'Loyer',
        'electricite' => 'Électricité',
        'eau' => 'Eau',
        'salaires' => 'Salaires',
        'transport' => 'Transport',
        'entretien' => 'Entretien et réparations',
        'impots' => 'Impôts et taxes',
        'autre' => 'Autre',
    ];

    protected $fillable = ['user_id', 'date', 'categorie', 'libelle', 'montant'];

    protected function casts(): array
    {
        return ['montant' => 'integer'];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function getCategorieLibelleAttribute(): string
    {
        return __(self::CATEGORIES[$this->categorie] ?? $this->categorie);
    }
}
