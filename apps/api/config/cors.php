<?php

$webAppUrl = rtrim((string) env('WEB_APP_URL', 'https://sahabaplatform.com'), '/');
$webHost = strtolower((string) (parse_url($webAppUrl, PHP_URL_HOST) ?: 'sahabaplatform.com'));
$baseHost = preg_replace('/^www\./i', '', $webHost);

$configuredOrigins = array_values(array_filter(array_map(
    static fn (string $origin): string => rtrim(trim($origin), '/'),
    explode(',', (string) env('CORS_ALLOWED_ORIGINS', ''))
)));

if ($configuredOrigins === []) {
    $configuredOrigins = [$webAppUrl];

    if ($baseHost !== '' && ! in_array($baseHost, ['localhost', '127.0.0.1'], true)) {
        $scheme = parse_url($webAppUrl, PHP_URL_SCHEME) ?: 'https';
        $configuredOrigins[] = "{$scheme}://{$baseHost}";
        $configuredOrigins[] = "{$scheme}://www.{$baseHost}";
    }

    $configuredOrigins = array_values(array_unique($configuredOrigins));
}

$configuredPatterns = array_values(array_filter(array_map(
    static fn (string $pattern): string => trim($pattern),
    explode(',', (string) env('CORS_ALLOWED_ORIGIN_PATTERNS', ''))
)));

if ($configuredPatterns === [] && $baseHost !== '' && ! in_array($baseHost, ['localhost', '127.0.0.1'], true)) {
    $configuredPatterns = [
        '#^https://([a-z0-9-]+\.)?'.preg_quote($baseHost, '#').'$#',
    ];
}

return [

    /*
    |--------------------------------------------------------------------------
    | Cross-Origin Resource Sharing (CORS) Configuration
    |--------------------------------------------------------------------------
    */

    'paths' => ['api/*'],

    'allowed_methods' => ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],

    'allowed_origins' => $configuredOrigins,

    'allowed_origins_patterns' => $configuredPatterns,

    'allowed_headers' => [
        'Accept',
        'Authorization',
        'Content-Type',
        'X-Dialect',
        'Origin',
        'X-Requested-With',
        'X-Tenant',
        'X-Tenant-Slug',
        'X-Tenant-ID',
        'X-Request-ID',
    ],

    'exposed_headers' => [
        'X-Request-ID',
        'X-Tenant-ID',
        'X-Tenant-Slug',
        'X-Access-Version',
    ],

    'max_age' => 86400,

    'supports_credentials' => false,

];
