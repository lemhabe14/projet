@extends('layouts.app')

@section('title', 'Connexion')

@section('content')
    <div class="card">
        <h1>{{ config('app.name') }}</h1>
        <p class="muted" style="margin-top: 0;">Connectez-vous pour continuer.</p>

        <form method="POST" action="{{ route('login') }}">
            @csrf

            <label for="email">Email</label>
            <input id="email" type="email" name="email" value="{{ old('email') }}" required autofocus>
            @error('email') <div class="error">{{ $message }}</div> @enderror

            <label for="password">Mot de passe</label>
            <input id="password" type="password" name="password" required>

            <label style="font-weight: normal;">
                <input type="checkbox" name="remember"> Se souvenir de moi
            </label>

            <button type="submit" class="btn btn-lg mt">Se connecter</button>
        </form>
    </div>
@endsection
