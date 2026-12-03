@extends('layouts.app')

@section('title', $produit->exists ? __('Modifier un produit') : __('Nouveau produit'))

@section('content')
    <div class="entete">
        <div>
            <h1>{{ $produit->exists ? __('Modifier « :nom »', ['nom' => $produit->nom]) : __('Nouveau produit') }}</h1>
            <p><a href="{{ route('produits.index') }}">{{ __('← Retour aux produits') }}</a></p>
        </div>
    </div>

    <div class="card" style="max-width: 520px;">
        <form method="POST" action="{{ $produit->exists ? route('produits.update', $produit) : route('produits.store') }}">
            @csrf
            @if ($produit->exists) @method('PUT') @endif

            <label for="nom">{{ __('Nom') }}</label>
            <input id="nom" type="text" name="nom" value="{{ old('nom', $produit->nom) }}" required autofocus>
            @error('nom') <div class="error">{{ $message }}</div> @enderror

            <label for="categorie_id">{{ __('Catégorie') }}</label>
            <select id="categorie_id" name="categorie_id">
                <option value="">{{ __('— Sans catégorie —') }}</option>
                @foreach ($categories as $categorie)
                    <option value="{{ $categorie->id }}" @selected(old('categorie_id', $produit->categorie_id) == $categorie->id)>{{ $categorie->nom }}</option>
                @endforeach
            </select>
            @if ($categories->isEmpty())
                <div class="muted" style="font-size: .9rem; margin-top: 4px;"><a href="{{ route('categories.index') }}">{{ __('Créer des catégories') }}</a></div>
            @endif

            <label for="prix">{{ __('Prix (MRU)') }}</label>
            <input id="prix" type="number" name="prix" min="0" step="1" value="{{ old('prix', $produit->prix) }}" required>
            @error('prix') <div class="error">{{ $message }}</div> @enderror

            <label style="font-weight: normal;">
                <input type="checkbox" name="actif" value="1" @checked(old('actif', $produit->actif))> {{ __('Actif (visible à la caisse)') }}
            </label>

            {{-- Recette : relie le produit au stock --}}
            <fieldset class="recette mt">
                <legend>{{ __('Recette (pour 1 pièce)') }}</legend>
                <p class="muted aide">{{ __('Les matières du stock utilisées pour fabriquer 1 pièce. Quand vous enregistrez la production, ces quantités sont retirées du stock.') }}</p>
                @if ($errors->has('recette.*'))
                    <div class="error">{{ $errors->first('recette.*') }}</div>
                @endif

                @if ($matieres->isEmpty())
                    <p class="muted">{!! __('Aucune matière dans le stock. :lien.', ['lien' => '<a href="'.e(route('stock.create')).'">'.e(__('Ajouter une matière')).'</a>']) !!}</p>
                @else
                    @php($lignesRecette = old('recette', $produit->recette->map(fn ($r) => ['matiere_id' => $r->matiere_id, 'quantite' => rtrim(rtrim(number_format($r->quantite, 3, '.', ''), '0'), '.')])->all()))
                    <div id="recette-lignes">
                        @foreach ($lignesRecette as $i => $ligne)
                            @include('produits._ligne_recette', ['i' => $i, 'ligne' => $ligne])
                        @endforeach
                    </div>
                    <template id="recette-modele">
                        @include('produits._ligne_recette', ['i' => '__N__', 'ligne' => []])
                    </template>
                    <button type="button" class="btn btn-2 btn-sm" id="recette-ajouter">+ {{ __('Ajouter une matière') }}</button>
                @endif
            </fieldset>

            <div class="inline mt">
                <button class="btn">{{ __('Enregistrer') }}</button>
                <a href="{{ route('produits.index') }}" class="btn btn-2">{{ __('Annuler') }}</a>
            </div>
        </form>

        @if ($produit->exists)
            <form method="POST" action="{{ route('produits.destroy', $produit) }}" class="mt"
                  onsubmit="return confirm(@js(__("Supprimer « :nom » ? Les anciennes ventes restent dans l'historique.", ['nom' => $produit->nom])))">
                @csrf @method('DELETE')
                <button class="btn btn-danger btn-sm">{{ __('Supprimer ce produit') }}</button>
            </form>
        @endif
    </div>
@endsection

@push('scripts')
<script>
    // Recette : ajouter / retirer une ligne, afficher l'unité de la matière choisie
    (function () {
        var lignes = document.getElementById('recette-lignes');
        var modele = document.getElementById('recette-modele');
        if (!lignes || !modele) return;
        var compteur = lignes.children.length + 1000;

        function unite(ligne) {
            var choix = ligne.querySelector('select').selectedOptions[0];
            ligne.querySelector('.unite').textContent = choix && choix.dataset.unite ? choix.dataset.unite : '';
        }
        function ajouter(focus) {
            lignes.insertAdjacentHTML('beforeend', modele.innerHTML.replace(/__N__/g, compteur++));
            if (focus) lignes.lastElementChild.querySelector('select').focus();
        }

        document.getElementById('recette-ajouter').addEventListener('click', function () { ajouter(true); });
        lignes.addEventListener('change', function (e) { if (e.target.tagName === 'SELECT') unite(e.target.closest('.ligne-recette')); });
        lignes.addEventListener('click', function (e) {
            var bouton = e.target.closest('.retirer');
            if (bouton) bouton.closest('.ligne-recette').remove();
        });
        Array.prototype.forEach.call(lignes.children, unite);
        if (!lignes.children.length) ajouter(false); // une ligne vide prête à remplir
    })();
</script>
@endpush
