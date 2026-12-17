<?php

namespace Tests\Feature\Performance;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * PERF-02: `throttle:api` runs on every API request. On the database cache store it costs 8 queries on the
 * control DB (including a SELECT ... FOR UPDATE); CACHE_LIMITER_STORE moves the limiter to its own store.
 * The stores are read at boot (the RateLimiter is a singleton), so they are set in the environment before setUp().
 */
class RateLimiterStoreTest extends TestCase
{
    use RefreshDatabase;

    private const ENV = ['CACHE_STORE', 'CACHE_LIMITER_STORE'];

    protected function setUp(): void
    {
        $_SERVER['CACHE_STORE'] = 'database';
        $_SERVER['CACHE_LIMITER_STORE'] = str_contains($this->name(), 'separate_limiter') ? 'array' : '';

        parent::setUp();
    }

    protected function tearDown(): void
    {
        parent::tearDown();

        foreach (self::ENV as $name) {
            unset($_SERVER[$name]);
        }
    }

    public function test_limiter_follows_the_database_cache_store_when_not_configured(): void
    {
        $this->assertNull(config('cache.limiter'));

        $queries = $this->limiterQueriesFor(fn () => $this->getJson('/api/v1/health')->assertOk());

        $this->assertCount(8, $queries);
        $this->assertCount(1, array_filter($queries, fn (string $sql) => str_contains($sql, 'for update')));
    }

    public function test_separate_limiter_store_takes_rate_limiting_off_the_database(): void
    {
        $this->assertSame('array', config('cache.limiter'));
        $this->assertSame('database', config('cache.default'));

        $queries = $this->limiterQueriesFor(fn () => $this->getJson('/api/v1/health')->assertOk());

        $this->assertSame([], $queries);
    }

    public function test_separate_limiter_store_still_limits_requests(): void
    {
        config(['platform.api_rate_limit.per_ip' => 2]);

        $this->getJson('/api/v1/health')->assertOk()->assertHeader('X-RateLimit-Limit', '2');
        $this->getJson('/api/v1/health')->assertOk();
        $this->getJson('/api/v1/health')->assertStatus(429);
    }

    /**
     * SQL of the queries on the cache tables, minus the health endpoint's own cache probe.
     *
     * @return list<string>
     */
    private function limiterQueriesFor(callable $request): array
    {
        $queries = [];
        DB::listen(function ($query) use (&$queries): void {
            $isHealthProbe = collect($query->bindings)->contains(fn ($b) => is_string($b) && str_ends_with($b, 'health_check_ping'));
            if (preg_match('/"cache(_locks)?"/', $query->sql) && ! $isHealthProbe) {
                $queries[] = strtolower($query->sql);
            }
        });

        $request();

        return $queries;
    }
}
