{{-- Une ligne de recette : matière + quantité pour 1 pièce --}}
<div class="ligne-recette">
    <select name="recette[{{ $i }}][matiere_id]" aria-label="{{ __('Matière') }}">
        <option value="">{{ __('— Matière —') }}</option>
        @foreach ($matieres as $matiere)
            <option value="{{ $matiere->id }}" data-unite="{{ $matiere->unite }}" @selected(($ligne['matiere_id'] ?? null) == $matiere->id)>{{ $matiere->nom }}</option>
        @endforeach
    </select>
    <input type="number" name="recette[{{ $i }}][quantite]" value="{{ $ligne['quantite'] ?? '' }}" min="0" step="any" inputmode="decimal"
           placeholder="0,25" aria-label="{{ __('Quantité pour 1 pièce') }}">
    <span class="unite muted"></span>
    <button type="button" class="btn btn-2 btn-sm retirer" aria-label="{{ __('Retirer') }}">✕</button>
</div>
