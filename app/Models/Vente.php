<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Vente extends Model
{
    public const MODES_PAIEMENT = [
        'especes' => 'Espèces',
        'bankily' => 'Bankily',
        'masrvi' => 'Masrvi',
        'sedad' => 'Sedad',
    ];

    protected $fillable = ['user_id', 'commande_id', 'total', 'mode_paiement', 'montant_recu'];

    protected function casts(): array
    {
        return [
            'total' => 'integer',
            'montant_recu' => 'integer',
        ];
    }

    public function lignes(): HasMany
    {
        return $this->hasMany(VenteLigne::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function commande(): BelongsTo
    {
        return $this->belongsTo(Commande::class);
    }

    public function getModePaiementLibelleAttribute(): string
    {
        return __(self::MODES_PAIEMENT[$this->mode_paiement] ?? $this->mode_paiement);
    }

    public function getMonnaieRendueAttribute(): ?int
    {
        return $this->montant_recu === null ? null : $this->montant_recu - $this->total;
    }
}
