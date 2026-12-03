@switch($matiere->etat)
    @case('epuise')
        <span class="badge danger">✕ Épuisé</span>
        @break
    @case('bas')
        <span class="badge alerte">⚠ Stock bas</span>
        @break
    @default
        <span class="badge ok">✓ OK</span>
@endswitch
