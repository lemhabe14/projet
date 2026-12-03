@switch($commande->statut)
    @case('a_preparer')
        <span class="badge alerte">● {{ __('À préparer') }}</span>
        @break
    @case('prete')
        <span class="badge ok">✓ {{ __('Prête') }}</span>
        @break
    @case('retiree')
        <span class="badge">✓ {{ __('Retirée') }}</span>
        @break
    @default
        <span class="badge danger">✕ {{ __('Annulée') }}</span>
@endswitch