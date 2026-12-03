@extends('layouts.app')

@section('title', 'Stock')

@section('content')
    <div class="entete">
        <div>
            <h1>Stock des matières premières</h1>
            <p>
                {{ $matieres->count() }} matière(s)
                @if ($nbAlertes) · <strong style="color: #8a4b00;">⚠ {{ $nbAlertes }} à racheter</strong> @endif
            </p>
        </div>
        <a href="{{ route('stock.create') }}" class="btn">+ Nouvelle matière</a>
    </div>

    @if ($errors->any())
        <div class="flash erreur">{{ $errors->first() }}</div>
    @endif

    <div class="card">
        @if ($matieres->isEmpty())
            <p class="muted">Aucune matière première. <a href="{{ route('stock.create') }}">Ajoutez la farine, le sucre, la levure…</a></p>
        @else
            <table>
                <thead>
                    <tr>
                        <th>Matière</th>
                        <th class="right">En stock</th>
                        <th class="right">Seuil d'alerte</th>
                        <th>État</th>
                        <th>Entrée / sortie rapide</th>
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
                                    <select name="type" aria-label="Type de mouvement pour {{ $matiere->nom }}">
                                        <option value="sortie">− Sortie</option>
                                        <option value="entree">+ Entrée</option>
                                    </select>
                                    <input type="number" name="quantite" min="0" step="any" required class="qte-saisie"
                                           aria-label="Quantité de {{ $matiere->nom }} en {{ $matiere->unite }}" placeholder="{{ $matiere->unite }}">
                                    <button class="btn btn-2 btn-sm">OK</button>
                                </form>
                            </td>
                        </tr>
                    @endforeach
                </tbody>
            </table>
            <p class="muted mt" style="font-size: .9rem; margin-bottom: 0;">
                Sortie = utilisée pour la production. Entrée = achat ou livraison. Pour corriger le stock après un comptage, ouvrez la matière et faites un inventaire.
            </p>
        @endif
    </div>
@endsection
