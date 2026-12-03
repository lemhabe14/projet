@extends('layouts.app')

@section('title', __('Achat n° :id', ['id' => $achat->id]))

@section('content')
    <div class="entete">
        <div>
            <h1>{{ __('Achat n° :id', ['id' => $achat->id]) }} · {{ $achat->fournisseur->nom }}</h1>
            <p>
                <a href="{{ route('achats.index') }}">{{ __('← Retour aux achats') }}</a>
                · {{ \Carbon\Carbon::parse($achat->date)->format('d/m/Y') }}
                @if ($achat->user) · {{ __('saisi par :nom', ['nom' => $achat->user->name]) }} @endif
            </p>
        </div>
        <a href="{{ route('achats.create', ['fournisseur' => $achat->fournisseur_id]) }}" class="btn btn-2">+ {{ __('Autre achat chez ce fournisseur') }}</a>
    </div>

    @if ($errors->any())
        <div class="flash erreur">{{ $errors->first() }}</div>
    @endif

    <div class="grille g-4">
        <div class="card tuile">
            <div class="label">{{ __('Total') }}</div>
            <div class="valeur">{{ mru($achat->total) }}</div>
        </div>
        <div class="card tuile">
            <div class="label">{{ __('Payé') }}</div>
            <div class="valeur">{{ mru($achat->paye) }}</div>
        </div>
        <div class="card tuile">
            <div class="label">{{ __('Reste à payer') }}</div>
            <div class="valeur">{{ mru($achat->reste) }}</div>
            <div class="detail">
                @if ($achat->reste > 0) <span class="badge alerte">⚠ {{ __('À payer') }}</span> @else <span class="badge ok">✓ {{ __('Payé en entier') }}</span> @endif
            </div>
        </div>
    </div>

    <div class="grille g-2 mt" style="align-items: start;">
        <div class="card">
            <h2>{{ __('Détail') }}</h2>
            <table>
                <thead><tr><th>{{ __('Désignation') }}</th><th class="right">{{ __('Quantité') }}</th><th class="right">{{ __('Montant') }}</th></tr></thead>
                <tbody>
                    @foreach ($achat->lignes as $ligne)
                        <tr>
                            <td>
                                {{ $ligne->designation }}
                                @if ($ligne->matiere_id) <span class="badge">{{ __('entré en stock') }}</span> @endif
                            </td>
                            <td class="right nowrap">{{ $ligne->quantite !== null ? qte($ligne->quantite).' '.($ligne->matiere?->unite ?? '') : '—' }}</td>
                            <td class="right nowrap">{{ mru($ligne->montant) }}</td>
                        </tr>
                    @endforeach
                </tbody>
            </table>
            @if ($achat->note) <p class="muted">{{ __('Note : :note', ['note' => $achat->note]) }}</p> @endif
        </div>

        <div class="card">
            <h2>{{ __('Paiements') }}</h2>
            @if ($achat->paiements->isEmpty())
                <p class="muted">{{ __('Aucun paiement : tout est à crédit.') }}</p>
            @else
                <table>
                    <tbody>
                        @foreach ($achat->paiements as $p)
                            <tr>
                                <td>{{ \Carbon\Carbon::parse($p->date)->format('d/m/Y') }}</td>
                                <td class="muted">{{ $p->user?->name }}</td>
                                <td class="right nowrap">{{ mru($p->montant) }}</td>
                            </tr>
                        @endforeach
                    </tbody>
                </table>
            @endif

            @if ($achat->reste > 0)
                <form method="POST" action="{{ route('achats.payer', $achat) }}" class="mt">
                    @csrf
                    <div class="grille g-2">
                        <div>
                            <label for="montant">{{ __('Montant payé (MRU)') }}</label>
                            <input id="montant" type="number" name="montant" min="1" max="{{ $achat->reste }}" step="1" value="{{ old('montant', $achat->reste) }}" required>
                        </div>
                        <div>
                            <label for="date">{{ __('Date') }}</label>
                            <input id="date" type="date" name="date" value="{{ old('date', now()->format('Y-m-d')) }}" max="{{ now()->format('Y-m-d') }}" required>
                        </div>
                    </div>
                    <button class="btn mt">{{ __('Enregistrer le paiement') }}</button>
                </form>
            @endif
        </div>
    </div>

    <form method="POST" action="{{ route('achats.destroy', $achat) }}" class="mt"
          onsubmit="return confirm(@js(__('Supprimer l\'achat n° :id ? Les quantités entrées en stock seront retirées et les paiements effacés.', ['id' => $achat->id])))">
        @csrf @method('DELETE')
        <button class="btn btn-danger btn-sm">{{ __('Supprimer cet achat') }}</button>
    </form>
@endsection
