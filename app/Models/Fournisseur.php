<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasManyThrough;

class Fournisseur extends Model
{
    protected $fillable = ['nom', 'telephone', 'note'];

    public function achats(): HasMany
    {
        return $this->hasMany(Achat::class);
    }

    public function paiements(): HasManyThrough
    {
        return $this->hasManyThrough(PaiementAchat::class, Achat::class);
    }
}
