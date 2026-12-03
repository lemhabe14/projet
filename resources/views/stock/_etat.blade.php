@switch($matiere->etat)
    @case('epuise')
        <span class="badge danger">✕ {{ __('Épuisé') }}</span>
        @break
    @case('bas')
        <span class="badge alerte">⚠ {{ __('Stock bas') }}</span>
        @break
    @default
        <span class="badge ok">✓ {{ __('OK') }}</span>
@endswitch
