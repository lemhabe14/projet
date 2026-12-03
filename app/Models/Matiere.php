<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class Matiere extends Model
{
    public const UNITES = ['kg', 'g', 'L', 'sac', 'bouteille', 'paquet', 'pièce'];

    protected $fillable = ['nom', 'unite', 'stock', 'seuil_alerte'];

    protected function casts(): array
    {
        return [
            'stock' => 'float',
            'seuil_alerte' => 'float',
        ];
    }

    public function mouvements(): HasMany
    {
        return $this->hasMany(MouvementStock::class)->latest('id');
    }

    /** Matières dont le stock est au seuil d'alerte ou en dessous. */
    public function scopeEnAlerte(Builder $query): Builder
    {
        return $query->where(fn ($q) => $q
            ->where('stock', '<=', 0)
            ->orWhere(fn ($q) => $q->whereNotNull('seuil_alerte')->whereColumn('stock', '<=', 'seuil_alerte')));
    }

    /** ok, bas ou epuise */
    public function getEtatAttribute(): string
    {
        if ($this->stock <= 0) {
            return 'epuise';
        }

        return $this->seuil_alerte !== null && $this->stock <= $this->seuil_alerte ? 'bas' : 'ok';
    }

    /**
     * Enregistre un mouvement et met à jour le stock.
     * entree / sortie : $quantite est positive. inventaire : $quantite est le stock compté.
     */
    public function mouvement(string $type, float $quantite, ?int $userId = null, ?string $note = null): MouvementStock
    {
        return DB::transaction(function () use ($type, $quantite, $userId, $note) {
            $matiere = static::lockForUpdate()->findOrFail($this->id);

            $variation = match ($type) {
                'entree' => $quantite,
                'sortie' => -$quantite,
                'inventaire' => $quantite - $matiere->stock,
            };

            $nouveauStock = round($matiere->stock + $variation, 3);
            if ($nouveauStock < 0) {
                throw ValidationException::withMessages([
                    'quantite' => __('Stock insuffisant : il reste :quantite :unite de :nom. Si le stock réel est différent, faites un inventaire.', [
                        'quantite' => qte($matiere->stock),
                        'unite' => $matiere->unite,
                        'nom' => $matiere->nom,
                    ]),
                ]);
            }

            $matiere->update(['stock' => $nouveauStock]);
            $this->stock = $nouveauStock;

            return $matiere->mouvements()->create([
                'user_id' => $userId,
                'type' => $type,
                'quantite' => round($variation, 3),
                'stock_apres' => $nouveauStock,
                'note' => $note,
            ]);
        });
    }
}
