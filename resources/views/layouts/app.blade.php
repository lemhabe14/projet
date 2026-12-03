<!DOCTYPE html>
@php($langue = app()->getLocale())
<html lang="{{ $langue }}" dir="{{ $langue === 'ar' ? 'rtl' : 'ltr' }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>@yield('title', __('Accueil')) · {{ __(config('app.name')) }}</title>
    <link rel="stylesheet" href="{{ asset('css/app.css') }}">
</head>
<body>
@auth
    <div class="app">
        <aside class="menu">
            <a class="logo" href="{{ route('dashboard') }}">{{ __(config('app.name')) }}</a>
            <nav>
                <a href="{{ route('dashboard') }}" @class(['actif' => request()->routeIs('dashboard')])>{{ __('Tableau de bord') }}</a>
                <a href="{{ route('caisse') }}" @class(['actif' => request()->routeIs('caisse')])>{{ __('Caisse') }}</a>
                <a href="{{ route('ventes.index') }}" @class(['actif' => request()->routeIs('ventes.*')])>{{ __('Ventes') }}</a>
                <a href="{{ route('commandes.index') }}" @class(['actif' => request()->routeIs('commandes.*')])>{{ __('Commandes') }}</a>
                <a href="{{ route('production.index') }}" @class(['actif' => request()->routeIs('production.*')])>{{ __('Production') }}</a>
                <a href="{{ route('stock.index') }}" @class(['actif' => request()->routeIs('stock.*')])>{{ __('Stock') }}</a>
                <a href="{{ route('achats.index') }}" @class(['actif' => request()->routeIs('achats.*', 'fournisseurs.*')])>{{ __('Achats') }}</a>
                <a href="{{ route('depenses.index') }}" @class(['actif' => request()->routeIs('depenses.*')])>{{ __('Dépenses') }}</a>
                <a href="{{ route('produits.index') }}" @class(['actif' => request()->routeIs('produits.*')])>{{ __('Produits') }}</a>
                <a href="{{ route('categories.index') }}" @class(['actif' => request()->routeIs('categories.*')])>{{ __('Catégories') }}</a>
            </nav>
            <div class="bas">
                @include('layouts._langues')
                <form method="POST" action="{{ route('logout') }}">
                    @csrf
                    {{ auth()->user()->name }} ·
                    <button type="submit">{{ __('Déconnexion') }}</button>
                </form>
            </div>
        </aside>

        <main class="contenu">
            @if (session('succes'))
                <div class="flash no-print">{{ session('succes') }}</div>
            @endif
            @if (session('erreur'))
                <div class="flash erreur no-print">{{ session('erreur') }}</div>
            @endif

            @yield('content')
        </main>
    </div>
@else
    <main class="invite">
        <div class="langues-invite">@include('layouts._langues')</div>
        @yield('content')
    </main>
@endauth
@stack('scripts')
</body>
</html>
