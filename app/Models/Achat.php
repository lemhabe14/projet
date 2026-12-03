<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\DB;

class Achat extends Model
{
    protected $fillable = ['fournisseur_id', 'user_id', 'date', 'total', 'note'];

    protected function casts(): array
    {
        return ['total' => 'integer'];
    }

    public function fournisseur(): BelongsTo
    {
        return $this->belongsTo(Fournisseur::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function lignes(): HasMany
    {
        return $this->hasMany(AchatLigne::class);
    }

    public function paiements(): HasMany
    {
        return $this->hasMany(PaiementAchat::class)->orderBy('date')->orderBy('id');
    }

    /** Ajoute la colonne « paye » (somme des paiements) à la requête. */
    public function scopeAvecPaye(Builder $query): Builder
    {
        return $query->withSum('paiements as paye', 'montant');
    }

    /** Achats pas encore payés en entier. */
    public function scopeNonSoldes(Builder $query): Builder
    {
        return $query->whereRaw('total > (select coalesce(sum(montant), 0) from paiements_achat where paiements_achat.achat_id = achats.id)');
    }

    public function getPayeAttribute($valeur): int
    {
        // déjà chargé avec avecPaye() (null = aucun paiement), sinon on le calcule
        return array_key_exists('paye', $this->attributes)
            ? (int) $valeur
            : (int) $this->paiements()->sum('montant');
    }

    public function getResteAttribute(): int
    {
        return $this->total - $this->paye;
    }

    /** Montant total dû aux fournisseurs (tous achats confondus). */
    public static function resteDuTotal(?int $fournisseurId = null): int
    {
        $achats = static::query()->when($fournisseurId, fn ($q) => $q->where('fournisseur_id', $fournisseurId));
        $paiements = DB::table('paiements_achat')
            ->join('achats', 'achats.id', '=', 'paiements_achat.achat_id')
            ->when($fournisseurId, fn ($q) => $q->where('achats.fournisseur_id', $fournisseurId));

        return (int) $achats->sum('total') - (int) $paiements->sum('paiements_achat.montant');
    }
}
