<?php

namespace App\Models;

use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Commande extends Model
{
    public const STATUTS = [
        'a_preparer' => 'À préparer',
        'prete' => 'Prête',
        'retiree' => 'Retirée',
        'annulee' => 'Annulée',
    ];

    protected $attributes = ['statut' => 'a_preparer'];

    protected $fillable = ['user_id', 'client', 'telephone', 'date_retrait', 'heure_retrait', 'description', 'prix', 'statut'];

    protected function casts(): array
    {
        return ['prix' => 'integer'];
    }

    public function ventes(): HasMany
    {
        return $this->hasMany(Vente::class)->oldest('id');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /** Commandes pas encore retirées ni annulées. */
    public function scopeEnCours(Builder $query): Builder
    {
        return $query->whereIn('statut', ['a_preparer', 'prete']);
    }

    public function getEstEnCoursAttribute(): bool
    {
        return in_array($this->statut, ['a_preparer', 'prete'], true);
    }

    public function getStatutLibelleAttribute(): string
    {
        return __(self::STATUTS[$this->statut] ?? $this->statut);
    }

    public function getPayeAttribute($valeur): int
    {
        return array_key_exists('paye', $this->attributes)
            ? (int) $valeur
            : (int) $this->ventes()->sum('total');
    }

    public function getResteAttribute(): int
    {
        return max(0, $this->prix - $this->paye);
    }

    public function getDateRetraitCarbonAttribute(): CarbonImmutable
    {
        return CarbonImmutable::createFromFormat('Y-m-d', $this->date_retrait)->startOfDay();
    }

    /** « Aujourd'hui », « Demain », « En retard » ou la date. */
    public function getQuandAttribute(): string
    {
        $date = $this->date_retrait_carbon;
        if ($this->est_en_cours && $date->isPast() && ! $date->isToday()) {
            return __('En retard');
        }

        return match (true) {
            $date->isToday() => __("Aujourd'hui"),
            $date->isTomorrow() => __('Demain'),
            default => ucfirst($date->isoFormat('ddd D MMM')),
        };
    }

    /**
     * Encaisse un montant pour cette commande : enregistré comme une vente,
     * il compte dans le chiffre d'affaires et la clôture de caisse du jour.
     */
    public function encaisser(int $montant, string $modePaiement, ?int $userId, string $libelle): Vente
    {
        $vente = Vente::create([
            'user_id' => $userId,
            'commande_id' => $this->id,
            'total' => $montant,
            'mode_paiement' => $modePaiement,
            'montant_recu' => $modePaiement === 'especes' ? $montant : null,
        ]);

        $vente->lignes()->create([
            'produit_id' => null,
            'nom' => $libelle.' commande n° '.$this->id.' – '.$this->client,
            'prix_unitaire' => $montant,
            'quantite' => 1,
            'total' => $montant,
        ]);

        return $vente;
    }
}
