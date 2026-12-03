<!DOCTYPE html>
<html lang="fr">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>@yield('title', 'Accueil') · {{ config('app.name') }}</title>
    <link rel="stylesheet" href="{{ asset('css/app.css') }}">
</head>
<body>
@auth
    <div class="app">
        <aside class="menu">
            <a class="logo" href="{{ route('dashboard') }}">{{ config('app.name') }}</a>
            <nav>
                <a href="{{ route('dashboard') }}" @class(['actif' => request()->routeIs('dashboard')])>Tableau de bord</a>
                <a href="{{ route('caisse') }}" @class(['actif' => request()->routeIs('caisse')])>Caisse</a>
                <a href="{{ route('ventes.index') }}" @class(['actif' => request()->routeIs('ventes.*')])>Ventes</a>
                <a href="{{ route('commandes.index') }}" @class(['actif' => request()->routeIs('commandes.*')])>Commandes</a>
                <a href="{{ route('production.index') }}" @class(['actif' => request()->routeIs('production.*')])>Production</a>
                <a href="{{ route('stock.index') }}" @class(['actif' => request()->routeIs('stock.*')])>Stock</a>
                <a href="{{ route('achats.index') }}" @class(['actif' => request()->routeIs('achats.*', 'fournisseurs.*')])>Achats</a>
                <a href="{{ route('depenses.index') }}" @class(['actif' => request()->routeIs('depenses.*')])>Dépenses</a>
                <a href="{{ route('produits.index') }}" @class(['actif' => request()->routeIs('produits.*')])>Produits</a>
                <a href="{{ route('categories.index') }}" @class(['actif' => request()->routeIs('categories.*')])>Catégories</a>
            </nav>
            <div class="bas">
                <form method="POST" action="{{ route('logout') }}">
                    @csrf
                    {{ auth()->user()->name }} ·
                    <button type="submit">Déconnexion</button>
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
        @yield('content')
    </main>
@endauth
@stack('scripts')
</body>
</html>
