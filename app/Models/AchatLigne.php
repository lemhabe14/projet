<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AchatLigne extends Model
{
    protected $fillable = ['matiere_id', 'designation', 'quantite', 'montant'];

    protected function casts(): array
    {
        return [
            'quantite' => 'float',
            'montant' => 'integer',
        ];
    }

    public function achat(): BelongsTo
    {
        return $this->belongsTo(Achat::class);
    }

    public function matiere(): BelongsTo
    {
        return $this->belongsTo(Matiere::class);
    }
}
