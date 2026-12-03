@extends('layouts.app')

@section('title', __('Dépenses'))

@section('content')
    <div class="entete">
        <div>
            <h1>{{ __('Dépenses de :mois', ['mois' => $mois->isoFormat('MMMM YYYY')]) }}</h1>
            <p>{{ __('Loyer, électricité, salaires, transport… Les achats de farine, sucre, etc. se saisissent dans') }} <a href="{{ route('achats.index') }}">{{ __('Achats') }}</a>.</p>
        </div>
        <div class="inline">
            <a href="{{ route('depenses.index', ['mois' => $mois->subMonth()->format('Y-m')]) }}" class="btn btn-2" aria-label="{{ __('Mois précédent') }}">{{ __('←') }}</a>
            <form method="GET" class="inline">
                <input type="month" name="mois" value="{{ $mois->format('Y-m') }}" max="{{ now()->format('Y-m') }}" aria-label="{{ __('Mois') }}" onchange="this.form.submit()">
            </form>
            @if ($mois->lt(today()->startOfMonth()))
                <a href="{{ route('depenses.index', ['mois' => $mois->addMonth()->format('Y-m')]) }}" class="btn btn-2" aria-label="{{ __('Mois suivant') }}">{{ __('→') }}</a>
            @endif
        </div>
    </div>

    @if ($errors->any())
        <div class="flash erreur">{{ $errors->first() }}</div>
    @endif

    <div class="grille" style="grid-template-columns: minmax(0, 2fr) minmax(0, 1fr); align-items: start;">
        <div>
            <div class="grille g-2">
                <div class="card tuile">
                    <div class="label">{{ __('Total du mois') }}</div>
                    <div class="valeur">{{ mru($total) }}</div>
                    <div class="detail">{{ __(':nb dépense(s)', ['nb' => $depenses->count()]) }}</div>
                </div>
                <div class="card">
                    <h2 style="font-size: .95rem;">{{ __('Par catégorie') }}</h2>
                    @if ($parCategorie->isEmpty())
                        <p class="muted" style="margin: 0;">{{ __('Rien ce mois-ci.') }}</p>
                    @else
                        @php($max = max(1, $parCategorie->max('total')))
                        <ul class="hbarres">
                            @foreach ($parCategorie as $c)
                                <li title="{{ __($c['libelle']) }} : {{ mru($c['total']) }}">
                                    <span class="nom">{{ __($c['libelle']) }}</span>
                                    <span class="piste">
                                        <span class="barre" style="width: {{ round($c['total'] * 100 / $max * 0.5, 1) }}%"></span>
                                        <span class="val">{{ mru($c['total']) }}</span>
                                    </span>
                                </li>
                            @endforeach
                        </ul>
                    @endif
                </div>
            </div>

            <div class="card mt">
                @if ($depenses->isEmpty())
                    <p class="muted">{{ __('Aucune dépense ce mois-ci.') }}</p>
                @else
                    <table>
                        <thead>
                            <tr><th>{{ __('Date') }}</th><th>{{ __('Catégorie') }}</th><th>{{ __('Détail') }}</th><th class="right">{{ __('Montant') }}</th><th>{{ __('Par') }}</th><th></th></tr>
                        </thead>
                        <tbody>
                            @foreach ($depenses as $d)
                                <tr>
                                    <td class="nowrap">{{ \Carbon\Carbon::parse($d->date)->format('d/m/Y') }}</td>
                                    <td>{{ $d->categorie_libelle }}</td>
                                    <td class="muted">{{ $d->libelle }}</td>
                                    <td class="right nowrap"><strong>{{ mru($d->montant) }}</strong></td>
                                    <td class="muted">{{ $d->user?->name ?? '—' }}</td>
                                    <td class="right">
                                        <form method="POST" action="{{ route('depenses.destroy', $d) }}"
                                              onsubmit="return confirm(@js(__('Supprimer la dépense « :depense » de :montant ?', ['depense' => $d->categorie_libelle.($d->libelle ? ' – '.$d->libelle : ''), 'montant' => mru($d->montant)])))">
                                            @csrf @method('DELETE')
                                            <button class="btn btn-danger btn-sm" aria-label="{{ __('Supprimer') }}">✕</button>
                                        </form>
                                    </td>
                                </tr>
                            @endforeach
                        </tbody>
                    </table>
                @endif
            </div>
        </div>

        <div class="card">
            <h2>{{ __('Nouvelle dépense') }}</h2>
            <form method="POST" action="{{ route('depenses.store') }}">
                @csrf
                <label for="date">{{ __('Date') }}</label>
                <input id="date" type="date" name="date" value="{{ old('date', now()->format('Y-m-d')) }}" max="{{ now()->format('Y-m-d') }}" required>

                <label for="categorie">{{ __('Catégorie') }}</label>
                <select id="categorie" name="categorie" required>
                    @foreach (\App\Models\Depense::CATEGORIES as $code => $libelle)
                        <option value="{{ $code }}" @selected(old('categorie') === $code)>{{ __($libelle) }}</option>
                    @endforeach
                </select>

                <label for="libelle">{{ __('Détail (facultatif)') }}</label>
                <input id="libelle" type="text" name="libelle" value="{{ old('libelle') }}" maxlength="150" placeholder="{{ __('Exemple : salaire de Mohamed, facture SOMELEC') }}">

                <label for="montant">{{ __('Montant (MRU)') }}</label>
                <input id="montant" type="number" name="montant" min="1" step="1" value="{{ old('montant') }}" required>

                <button class="btn mt">{{ __('Ajouter') }}</button>
            </form>
        </div>
    </div>
@endsection
