<!DOCTYPE html>
<html lang="fr">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>@yield('title', 'Accueil') · {{ config('app.name') }}</title>
    <style>
        * { box-sizing: border-box; }
        body { margin: 0; font-family: system-ui, sans-serif; background: #faf7f2; color: #3b2f2f; }
        header { display: flex; justify-content: space-between; align-items: center; padding: 12px 24px; background: #8b5a2b; color: #fff; }
        header a, header button { color: #fff; text-decoration: none; background: none; border: 0; font: inherit; cursor: pointer; }
        main { max-width: 1100px; margin: 24px auto; padding: 0 16px; }
        .card { background: #fff; border: 1px solid #e8dfd3; border-radius: 8px; padding: 24px; }
        .btn { display: inline-block; padding: 10px 18px; border: 0; border-radius: 6px; background: #8b5a2b; color: #fff; font: inherit; cursor: pointer; }
        label { display: block; margin: 12px 0 4px; font-weight: 600; }
        input[type=email], input[type=password], input[type=text] { width: 100%; padding: 10px; border: 1px solid #cbbfae; border-radius: 6px; font: inherit; }
        .error { color: #b00020; margin-top: 6px; }
    </style>
</head>
<body>
    @auth
        <header>
            <a href="{{ route('dashboard') }}"><strong>{{ config('app.name') }}</strong></a>
            <form method="POST" action="{{ route('logout') }}">
                @csrf
                <span>{{ auth()->user()->name }}</span> ·
                <button type="submit">Déconnexion</button>
            </form>
        </header>
    @endauth

    <main>
        @yield('content')
    </main>
</body>
</html>
