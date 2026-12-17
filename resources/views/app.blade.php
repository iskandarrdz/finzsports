<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}">
<head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="csrf-token" content="{{ csrf_token() }}" />
    <title>{{ isset($title) ? $title.' | ' : '' }}FINZ Sports</title>
    <meta name="description" content="Streamline sports facility bookings and social match creation with an intuitive platform that enhances user engagement and rewards participation." />
    <meta name="robots" content="noindex, nofollow" />
    @if (config('services.ai.enabled'))
        <meta name="finz-assistant" content="on" />
    @endif
    <link rel="icon" type="image/png" href="/images/finz-logo.png" />
    <meta name="theme-color" content="#121216" />
    <meta name="color-scheme" content="light dark" />
    <script>
        (function () {
            try {
                var t = localStorage.getItem('finz-theme');
                if (t !== 'light' && t !== 'dark') t = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
                if (t === 'dark') {
                    document.documentElement.classList.add('dark');
                    document.documentElement.style.colorScheme = 'dark';
                    document.querySelector('meta[name="theme-color"]').setAttribute('content', '#0E1014');
                }
            } catch (e) {}
        })();
    </script>
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:ital,wght@0,500;0,600;0,700;0,800;1,700;1,800&family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
    <style>html, body { height: 100%; margin: 0; } #root { height: 100%; } html.dark, html.dark body { background: #0E1014; }</style>

    @viteReactRefresh
    @vite('resources/js/main.tsx')
</head>
<body>
    {{-- The React app (resources/js) mounts here; React Router renders the page for the current URL. --}}
    <div id="root"></div>
</body>
</html>
