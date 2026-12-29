<?php

namespace Tests\Feature;

use Illuminate\Contracts\Queue\Queue as QueueContract;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Str;
use Mockery;
use RuntimeException;
use Tests\TestCase;

class HealthReportCommandTest extends TestCase
{
    use RefreshDatabase;

    public function test_health_report_counts_database_queue_and_failed_jobs(): void
    {
        config([
            'queue.default' => 'database',
            'queue.failed.driver' => 'database-uuids',
        ]);

        $now = time();
        DB::table('jobs')->insert([
            [
                'queue' => 'default',
                'payload' => '{}',
                'attempts' => 0,
                'reserved_at' => null,
                'available_at' => $now,
                'created_at' => $now,
            ],
            [
                'queue' => 'media',
                'payload' => '{}',
                'attempts' => 0,
                'reserved_at' => null,
                'available_at' => $now,
                'created_at' => $now,
            ],
        ]);

        $exit = Artisan::call('lms:health-report', ['--json' => true]);
        $this->assertSame(0, $exit);

        $json = json_decode(Artisan::output(), true, 512, JSON_THROW_ON_ERROR);
        $this->assertSame('ok', $json['checks']['queue_depth']['status']);
        $this->assertSame('pending=2 failed=0 (database)', $json['checks']['queue_depth']['detail']);

        DB::table('failed_jobs')->insert([
            'uuid' => (string) Str::uuid(),
            'connection' => 'database',
            'queue' => 'default',
            'payload' => '{}',
            'exception' => 'Boom',
            'failed_at' => now(),
        ]);

        $exitAfterFailure = Artisan::call('lms:health-report', ['--json' => true]);
        $this->assertSame(1, $exitAfterFailure);

        $jsonAfterFailure = json_decode(Artisan::output(), true, 512, JSON_THROW_ON_ERROR);
        $this->assertSame('warn', $jsonAfterFailure['checks']['queue_depth']['status']);
        $this->assertSame('pending=2 failed=1 (database)', $jsonAfterFailure['checks']['queue_depth']['detail']);
    }

    public function test_health_report_reads_redis_queue_depth_across_default_and_media_queues(): void
    {
        config([
            'queue.default' => 'redis',
            'queue.connections.redis.queue' => 'default',
            'queue.failed.driver' => 'database-uuids',
        ]);

        $mockQueue = Mockery::mock(QueueContract::class);
        $mockQueue->shouldReceive('size')->once()->with('default')->andReturn(4);
        $mockQueue->shouldReceive('size')->once()->with('media')->andReturn(3);

        Queue::shouldReceive('connection')->once()->with('redis')->andReturn($mockQueue);

        $exit = Artisan::call('lms:health-report', ['--json' => true]);
        $this->assertSame(0, $exit);

        $json = json_decode(Artisan::output(), true, 512, JSON_THROW_ON_ERROR);
        $this->assertSame('ok', $json['checks']['queue_depth']['status']);
        $this->assertSame('pending=7 failed=0 (redis)', $json['checks']['queue_depth']['detail']);
    }

    public function test_health_report_reports_error_when_redis_queue_is_unreachable(): void
    {
        config([
            'queue.default' => 'redis',
            'queue.connections.redis.queue' => 'default',
            'queue.failed.driver' => 'database-uuids',
        ]);

        Queue::shouldReceive('connection')
            ->once()
            ->with('redis')
            ->andThrow(new RuntimeException('Connection refused'));

        $exit = Artisan::call('lms:health-report', ['--json' => true]);
        $this->assertSame(1, $exit);

        $json = json_decode(Artisan::output(), true, 512, JSON_THROW_ON_ERROR);
        $this->assertSame('degraded', $json['overall_status']);
        $this->assertSame('error', $json['checks']['queue_depth']['status']);
        $this->assertStringContainsString('redis: Connection refused', $json['checks']['queue_depth']['detail']);
    }

    public function test_health_report_handles_sync_queue_driver(): void
    {
        config([
            'queue.default' => 'sync',
            'queue.failed.driver' => 'database-uuids',
        ]);

        $exit = Artisan::call('lms:health-report', ['--json' => true]);
        $this->assertSame(0, $exit);

        $json = json_decode(Artisan::output(), true, 512, JSON_THROW_ON_ERROR);
        $this->assertSame('ok', $json['checks']['queue_depth']['status']);
        $this->assertSame('pending=0 failed=0 (sync)', $json['checks']['queue_depth']['detail']);
    }
}
