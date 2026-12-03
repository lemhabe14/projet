@switch($commande->statut)
    @case('a_preparer')
        <span class="badge alerte">● À préparer</span>
        @break
    @case('prete')
        <span class="badge ok">✓ Prête</span>
        @break
    @case('retiree')
        <span class="badge">✓ Retirée</span>
        @break
    @default
        <span class="badge danger">✕ Annulée</span>
@endswitch
