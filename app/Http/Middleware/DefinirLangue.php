<?php

namespace App\Http\Middleware;

use Carbon\Carbon;
use Carbon\CarbonImmutable;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\App;
use Symfony\Component\HttpFoundation\Response;

/**
 * Applique la langue choisie (français ou arabe), gardée dans la session.
 */
class DefinirLangue
{
    public const LANGUES = ['fr' => 'Français', 'ar' => 'العربية'];

    public function handle(Request $request, Closure $next): Response
    {
        $langue = $request->session()->get('langue', config('app.locale'));

        if (array_key_exists($langue, self::LANGUES)) {
            App::setLocale($langue);
            Carbon::setLocale($langue);
            CarbonImmutable::setLocale($langue);
        }

        return $next($request);
    }
}
