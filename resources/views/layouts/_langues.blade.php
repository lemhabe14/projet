<div class="langues no-print" role="group" aria-label="{{ __('Langue') }}">
    @foreach (\App\Http\Middleware\DefinirLangue::LANGUES as $code => $nom)
        @if (app()->getLocale() === $code)
            <strong lang="{{ $code }}">{{ $nom }}</strong>
        @else
            <a href="{{ route('langue', $code) }}" lang="{{ $code }}">{{ $nom }}</a>
        @endif
        @unless ($loop->last) · @endunless
    @endforeach
</div>
