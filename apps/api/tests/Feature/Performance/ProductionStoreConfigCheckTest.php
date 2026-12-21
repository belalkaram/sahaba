<?php

namespace Tests\Feature\Performance;

use Illuminate\Support\Facades\Config;
use Tests\TestCase;

/** PERF-02: in production, lms:config:check warns (never fails) about database/file cache stores and database/sync queues. */
class ProductionStoreConfigCheckTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        // A production config that passes every existing FAIL check, so only the new lines decide the output.
        $this->app['env'] = 'production';
        Config::set('app.debug', false);
        Config::set('cors.allowed_origins', ['https://sahabaplatform.com']);
        Config::set('app.url', 'https://api.sahabaplatform.com');
        Config::set('services.google.connect_return_url', 'https://sahabaplatform.com/admin/integrations');
        Config::set('services.google.redirect_uri', 'https://api.sahabaplatform.com/api/v1/integrations/google/callback');
        Config::set('platform.tenant_subdomain_base', 'sahabaplatform.com');
        Config::set('identity.enabled', false);
    }

    protected function tearDown(): void
    {
        $this->app['env'] = 'testing';

        parent::tearDown();
    }

    public function test_warns_but_passes_when_cache_limiter_and_queue_use_the_database(): void
    {
        Config::set('cache.default', 'database');
        Config::set('cache.limiter', null);
        Config::set('queue.default', 'database');

        $this->artisan('lms:config:check')
            ->expectsOutputToContain('[WARN] CACHE_STORE: database (use redis)')
            ->expectsOutputToContain('[WARN] CACHE_LIMITER_STORE (rate limiter): database (use redis)')
            ->expectsOutputToContain('[WARN] QUEUE_CONNECTION: database (use redis)')
            ->assertSuccessful();
    }

    public function test_warns_on_file_cache_and_sync_queue(): void
    {
        Config::set('cache.default', 'file');
        Config::set('cache.limiter', 'file');
        Config::set('queue.default', 'sync');

        $this->artisan('lms:config:check')
            ->expectsOutputToContain('[WARN] CACHE_STORE: file (use redis)')
            ->expectsOutputToContain('[WARN] CACHE_LIMITER_STORE (rate limiter): file (use redis)')
            ->expectsOutputToContain('[WARN] QUEUE_CONNECTION: sync (use redis)')
            ->assertSuccessful();
    }

    public function test_limiter_store_is_checked_on_its_own(): void
    {
        Config::set('cache.default', 'redis');
        Config::set('cache.limiter', 'database');
        Config::set('queue.default', 'redis');

        $this->artisan('lms:config:check')
            ->expectsOutputToContain('[ OK ] CACHE_STORE: redis')
            ->expectsOutputToContain('[WARN] CACHE_LIMITER_STORE (rate limiter): database (use redis)')
            ->expectsOutputToContain('[ OK ] QUEUE_CONNECTION: redis')
            ->assertSuccessful();
    }

    public function test_redis_everywhere_has_no_warning(): void
    {
        Config::set('cache.default', 'redis');
        Config::set('cache.limiter', 'redis');
        Config::set('queue.default', 'redis');
        Config::set('mail.default', 'smtp');
        Config::set('mail.mailers.smtp.host', 'smtp.example.com');

        $this->artisan('lms:config:check')
            ->doesntExpectOutputToContain('[WARN]')
            ->expectsOutputToContain('[ OK ] CACHE_LIMITER_STORE (rate limiter): redis')
            ->assertSuccessful();
    }

    public function test_store_lines_are_not_printed_outside_production(): void
    {
        $this->app['env'] = 'testing';
        Config::set('cache.default', 'database');

        $this->artisan('lms:config:check')->doesntExpectOutputToContain('CACHE_STORE')->assertSuccessful();
    }
}
