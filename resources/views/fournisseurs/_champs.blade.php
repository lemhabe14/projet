<label for="nom">{{ __('Nom') }}</label>
<input id="nom" type="text" name="nom" value="{{ old('nom', $fournisseur->nom) }}" required>
@error('nom') <div class="error">{{ $message }}</div> @enderror

<label for="telephone">{{ __('Téléphone') }}</label>
<input id="telephone" type="text" name="telephone" value="{{ old('telephone', $fournisseur->telephone) }}" inputmode="tel">
@error('telephone') <div class="error">{{ $message }}</div> @enderror

<label for="note">{{ __('Note (facultatif)') }}</label>
<input id="note" type="text" name="note" value="{{ old('note', $fournisseur->note) }}" placeholder="{{ __('Exemple : livre le lundi') }}">
@error('note') <div class="error">{{ $message }}</div> @enderror
