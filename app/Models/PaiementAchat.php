<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PaiementAchat extends Model
{
    protected $table = 'paiements_achat';

    protected $fillable = ['user_id', 'date', 'montant'];

    protected function casts(): array
    {
        return ['montant' => 'integer'];
    }

    public function achat(): BelongsTo
    {
        return $this->belongsTo(Achat::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
