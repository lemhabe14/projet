<!DOCTYPE html>
@php($langue = app()->getLocale())
<html lang="{{ $langue }}" dir="{{ $langue === 'ar' ? 'rtl' : 'ltr' }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>@yield('title', __('Accueil')) · {{ __(config('app.name')) }}</title>
    <link rel="stylesheet" href="{{ asset('css/app.css') }}">
    <script>document.documentElement.classList.add('js');</script>
</head>
<body>
@auth
    <div class="app">
        <aside class="menu" id="menu">
            <div class="menu-haut">
                <a class="logo" href="{{ route('dashboard') }}">{{ __(config('app.name')) }}</a>
                {{-- Sur téléphone : bouton qui ouvre et ferme le menu --}}
                <button type="button" class="menu-bouton" aria-expanded="false" aria-controls="menu-contenu">
                    <span class="icone" aria-hidden="true">☰</span> @yield('title', __('Menu'))
                </button>
            </div>
            <div class="menu-contenu" id="menu-contenu">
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
@auth
<script>
    // Ouvre / ferme le menu sur téléphone (le bouton n'est visible que sur petit écran)
    (function () {
        var menu = document.getElementById('menu');
        var bouton = menu && menu.querySelector('.menu-bouton');
        if (!bouton) return;
        function basculer(ouvrir) {
            menu.classList.toggle('ouvert', ouvrir);
            bouton.setAttribute('aria-expanded', ouvrir ? 'true' : 'false');
            bouton.querySelector('.icone').textContent = ouvrir ? '✕' : '☰';
        }
        bouton.addEventListener('click', function () { basculer(!menu.classList.contains('ouvert')); });
        document.addEventListener('keydown', function (e) { if (e.key === 'Escape') basculer(false); });
    })();

    // Sur téléphone, les listes s'affichent ligne par ligne : chaque cellule reçoit le titre de sa colonne
    // (les tableaux de saisie et le ticket gardent leur forme)
    (function () {
        document.querySelectorAll('main table').forEach(function (table) {
            if (table.closest('.ticket') || table.classList.contains('lignes-achat')) return;
            if (!table.tHead || !table.tHead.rows.length) {
                // Sans titres : seuls les tableaux larges (4 colonnes ou plus) passent ligne par ligne
                if (table.id !== 'panier-table' && table.rows.length && table.rows[0].cells.length > 3) table.classList.add('empilable', 'sans-titres');
                return;
            }
            var titres = Array.prototype.slice.call(table.tHead.rows[0].cells);
            // Les tableaux de saisie (production) gardent leurs colonnes : ils reçoivent seulement les titres
            if (!table.classList.contains('saisie')) table.classList.add('empilable');
            var lignes = [];
            Array.prototype.forEach.call(table.tBodies, function (corps) { lignes = lignes.concat(Array.prototype.slice.call(corps.rows)); });
            if (table.tFoot) lignes = lignes.concat(Array.prototype.slice.call(table.tFoot.rows));
            lignes.forEach(function (ligne) {
                var colonne = 0;
                Array.prototype.forEach.call(ligne.cells, function (cellule) {
                    var titre = titres[colonne];
                    if (titre && cellule.colSpan === 1 && !cellule.hasAttribute('data-label')) cellule.setAttribute('data-label', titre.textContent.trim());
                    colonne += cellule.colSpan;
                });
            });
        });
    })();
</script>
@endauth
@stack('scripts')
</body>
</html>
