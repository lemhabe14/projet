@extends('layouts.app')

@section('title', 'Connexion')

@section('content')
    <div class="card" style="max-width: 400px; margin: 60px auto;">
        <h1 style="margin-top: 0;">{{ config('app.name') }}</h1>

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

            <button type="submit" class="btn" style="margin-top: 16px; width: 100%;">Se connecter</button>
        </form>
    </div>
@endsection
