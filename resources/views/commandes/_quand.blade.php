@php($quand = $commande->quand)
@if ($quand === __('En retard'))
    <span class="badge danger">⚠ {{ __('En retard') }} · {{ $commande->date_retrait_carbon->format('d/m') }}</span>
@elseif ($quand === __("Aujourd'hui"))
    <strong>{{ __("Aujourd'hui") }}</strong>
@else
    {{ $quand }}
@endif
@if ($commande->heure_retrait) <span class="muted">{{ __('à :heure', ['heure' => str_replace(':', 'h', $commande->heure_retrait)]) }}</span> @endif
