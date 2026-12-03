@php($quand = $commande->quand)
@if ($quand === 'En retard')
    <span class="badge danger">⚠ En retard · {{ $commande->date_retrait_carbon->format('d/m') }}</span>
@elseif ($quand === "Aujourd'hui")
    <strong>Aujourd'hui</strong>
@else
    {{ $quand }}
@endif
@if ($commande->heure_retrait) <span class="muted">à {{ str_replace(':', 'h', $commande->heure_retrait) }}</span> @endif
