@extends('layouts.app')

@section('title', $commande->exists ? __('Modifier la commande') : __('Nouvelle commande'))

@section('content')
    <div class="entete">
        <div>
            <h1>{{ $commande->exists ? __('Modifier la commande n° :id', ['id' => $commande->id]) : __('Nouvelle commande') }}</h1>
            <p><a href="{{ $commande->exists ? route('commandes.show', $commande) : route('commandes.index') }}">{{ __('← Retour') }}</a></p>
        </div>
    </div>

    @if ($errors->any())
        <div class="flash erreur">{{ $errors->first() }}</div>
    @endif

    <form method="POST" action="{{ $commande->exists ? route('commandes.update', $commande) : route('commandes.store') }}">
        @csrf
        @if ($commande->exists) @method('PUT') @endif

        <div class="grille" style="grid-template-columns: minmax(0, 2fr) minmax(0, 1fr); align-items: start;">
            <div class="card">
                <div class="grille g-2">
                    <div>
                        <label for="client">{{ __('Client') }}</label>
                        <input id="client" type="text" name="client" value="{{ old('client', $commande->client) }}" required autofocus>
                    </div>
                    <div>
                        <label for="telephone">{{ __('Téléphone') }}</label>
                        <input id="telephone" type="text" name="telephone" value="{{ old('telephone', $commande->telephone) }}" inputmode="tel">
                    </div>
                    <div>
                        <label for="date_retrait">{{ __('Date de retrait') }}</label>
                        <input id="date_retrait" type="date" name="date_retrait" value="{{ old('date_retrait', $commande->date_retrait) }}"
                               @unless ($commande->exists) min="{{ now()->format('Y-m-d') }}" @endunless required>
                    </div>
                    <div>
                        <label for="heure_retrait">{{ __('Heure (facultatif)') }}</label>
                        <input id="heure_retrait" type="time" name="heure_retrait" value="{{ old('heure_retrait', $commande->heure_retrait) }}">
                    </div>
                </div>

                <label for="description">{{ __('Ce que le client commande') }}</label>
                <textarea id="description" name="description" rows="4" required
                          placeholder="{{ __('Exemple : gâteau au chocolat pour 20 personnes, écrit « Joyeux anniversaire Amina »') }}">{{ old('description', $commande->description) }}</textarea>
            </div>

            <div class="card panier">
                <h2>{{ __('Prix') }}</h2>
                <label for="prix">{{ __('Prix total (MRU)') }}</label>
                <input id="prix" type="number" name="prix" min="1" step="1" value="{{ old('prix', $commande->prix) }}" required>

                @unless ($commande->exists)
                    <label for="acompte">{{ __('Acompte versé maintenant (MRU)') }}</label>
                    <input id="acompte" type="number" name="acompte" min="0" step="1" value="{{ old('acompte') }}" placeholder="{{ __("0 = pas d'acompte") }}">
                    <div class="modes mt" id="modes-acompte">
                        @foreach (\App\Models\Vente::MODES_PAIEMENT as $code => $libelle)
                            <label><input type="radio" name="mode_paiement" value="{{ $code }}" @checked(old('mode_paiement', 'especes') === $code)> <span>{{ __($libelle) }}</span></label>
                        @endforeach
                    </div>
                    <p class="muted" style="font-size: .85rem;">{{ __("L'acompte est enregistré dans la caisse du jour.") }}</p>
                @else
                    <p class="muted" style="font-size: .9rem;">{{ __('Déjà payé : :montant', ['montant' => mru($commande->paye)]) }}</p>
                @endunless

                <button class="btn btn-lg mt">{{ __('Enregistrer') }}</button>
            </div>
        </div>
    </form>
@endsection
