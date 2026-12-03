@extends('layouts.app')

@section('title', __('Stock'))

@section('content')
    <div class="entete">
        <div>
            <h1>{{ __('Stock des matières premières') }}</h1>
            <p>
                {{ __(':nb matière(s)', ['nb' => $matieres->count()]) }}
                @if ($nbAlertes) · <strong style="color: #8a4b00;">⚠ {{ __(':nb à racheter', ['nb' => $nbAlertes]) }}</strong> @endif
            </p>
        </div>
        <a href="{{ route('stock.create') }}" class="btn">+ {{ __('Nouvelle matière') }}</a>
    </div>

    @if ($errors->any())
        <div class="flash erreur">{{ $errors->first() }}</div>
    @endif

    <div class="card">
        @if ($matieres->isEmpty())
            <p class="muted">{{ __('Aucune matière première.') }} <a href="{{ route('stock.create') }}">{{ __('Ajoutez la farine, le sucre, la levure…') }}</a></p>
        @else
            <table>
                <thead>
                    <tr>
                        <th>{{ __('Matière') }}</th>
                        <th class="right">{{ __('En stock') }}</th>
                        <th class="right">{{ __("Seuil d'alerte") }}</th>
                        <th>{{ __('État') }}</th>
                        <th>{{ __('Entrée / sortie rapide') }}</th>
                    </tr>
                </thead>
                <tbody>
                    @foreach ($matieres as $matiere)
                        <tr>
                            <td><a href="{{ route('stock.show', $matiere) }}"><strong>{{ $matiere->nom }}</strong></a></td>
                            <td class="right nowrap"><strong>{{ qte($matiere->stock) }}</strong> {{ $matiere->unite }}</td>
                            <td class="right nowrap muted">{{ $matiere->seuil_alerte !== null ? qte($matiere->seuil_alerte).' '.$matiere->unite : '—' }}</td>
                            <td>@include('stock._etat')</td>
                            <td>
                                <form method="POST" action="{{ route('stock.mouvement', $matiere) }}" class="inline">
                                    @csrf
                                    <select name="type" aria-label="{{ __('Type de mouvement pour :matiere', ['matiere' => $matiere->nom]) }}">
                                        <option value="sortie">− {{ __('Sortie') }}</option>
                                        <option value="entree">+ {{ __('Entrée') }}</option>
                                    </select>
                                    <input type="number" name="quantite" min="0" step="any" required class="qte-saisie"
                                           aria-label="{{ __('Quantité de :matiere en :unite', ['matiere' => $matiere->nom, 'unite' => $matiere->unite]) }}" placeholder="{{ $matiere->unite }}">
                                    <button class="btn btn-2 btn-sm">{{ __('OK') }}</button>
                                </form>
                            </td>
                        </tr>
                    @endforeach
                </tbody>
            </table>
            <p class="muted mt" style="font-size: .9rem; margin-bottom: 0;">
                {{ __('Sortie = utilisée pour la production. Entrée = achat ou livraison. Pour corriger le stock après un comptage, ouvrez la matière et faites un inventaire.') }}
            </p>
        @endif
    </div>
@endsection
