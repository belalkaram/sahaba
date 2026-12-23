<?php

namespace Tests\Unit;

use App\Domain\Integrations\Google\Drive\DriveAccess;
use App\Domain\Integrations\Google\Drive\DriveStorage;
use App\Domain\Integrations\Google\Drive\DriveTarget;
use App\Domain\Integrations\Google\Drive\TenantFileStorage;
use App\Domain\Integrations\Google\GoogleDriveClient;
use App\Domain\Integrations\Google\GoogleNotConnectedException;
use App\Models\Tenant;
use App\Tenancy\TenantContext;
use App\Tenancy\TenantRunner;
use Illuminate\Foundation\Testing\TestCase as LaravelTestCase;
use Illuminate\Http\Client\Request as HttpRequest;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Mockery;

/**
 * DB-free unit tests for ADR-013 Google Drive-only storage (runs without PostgreSQL).
 */
class TenantFileStorageTest extends LaravelTestCase
{
    private const POOL_ACCOUNT_ID = '01950000-0000-7000-8000-000000000001';

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
        Config::set('filesystems.uploads_driver', 'google_drive');
    }

    protected function tearDown(): void
    {
        Mockery::close();
        parent::tearDown();
    }

    private function makeTenant(string $slug = 'school-alpha'): Tenant
    {
        $tenant = new Tenant;
        $tenant->id = '01950000-0000-7000-8000-000000000099';
        $tenant->slug = $slug;
        $tenant->name = 'School Alpha';

        return $tenant;
    }

    /** @param  array{kind: string, account_id?: string}  $ref */
    private function fakeAccess(array $ref, string $token = 'tok-drive'): DriveAccess
    {
        return new class($ref, $token) implements DriveAccess
        {
            /** @param array{kind: string, account_id?: string} $ref */
            public function __construct(
                private readonly array $ref,
                private readonly string $token,
            ) {}

            public function accessToken(): string
            {
                return $this->token;
            }

            public function storageRef(): array
            {
                return $this->ref;
            }
        };
    }

    private function makeStorage(DriveStorage $driveStorage, ?TenantContext $context = null, ?TenantRunner $runner = null): TenantFileStorage
    {
        return new TenantFileStorage(
            $driveStorage,
            new GoogleDriveClient,
            $context ?? new TenantContext,
            $runner ?? Mockery::mock(TenantRunner::class),
        );
    }

    public function test_filesystems_config_defaults_uploads_driver_to_google_drive(): void
    {
        $rawEnv = $_ENV['UPLOADS_DRIVER'] ?? null;
        $rawServer = $_SERVER['UPLOADS_DRIVER'] ?? null;
        $rawGetenv = getenv('UPLOADS_DRIVER');

        unset($_ENV['UPLOADS_DRIVER'], $_SERVER['UPLOADS_DRIVER']);
        putenv('UPLOADS_DRIVER');

        try {
            $config = require base_path('config/filesystems.php');
        } finally {
            if ($rawEnv !== null) {
                $_ENV['UPLOADS_DRIVER'] = $rawEnv;
            }
            if ($rawServer !== null) {
                $_SERVER['UPLOADS_DRIVER'] = $rawServer;
            }
            if ($rawGetenv !== false) {
                putenv('UPLOADS_DRIVER='.$rawGetenv);
            }
        }

        $this->assertSame('google_drive', $config['uploads_driver']);
        $this->assertArrayHasKey('tenant_private', $config['disks']);
    }

    public function test_is_google_drive_mode_returns_true_for_google_drive_and_false_for_local(): void
    {
        $storage = $this->makeStorage(Mockery::mock(DriveStorage::class));

        Config::set('filesystems.uploads_driver', 'google_drive');
        $this->assertTrue($storage->isGoogleDriveMode());

        Config::set('filesystems.uploads_driver', 'local');
        $this->assertFalse($storage->isGoogleDriveMode());
    }

    public function test_small_file_upload_uses_multipart_for_pool_and_tenant_and_writes_zero_local_files(): void
    {
        Http::fake([
            'https://www.googleapis.com/upload/drive/v3/files*' => Http::sequence()
                ->push(['id' => 'PoolFile_123456', 'name' => 'materials__lesson.pdf'], 200)
                ->push(['id' => 'TenantFile_7890', 'name' => 'materials__lesson.pdf'], 200),
        ]);

        $tenant = $this->makeTenant();
        $poolAccess = $this->fakeAccess(['kind' => 'pool', 'account_id' => self::POOL_ACCOUNT_ID]);
        $tenantAccess = $this->fakeAccess(['kind' => 'tenant']);

        $driveStorage = Mockery::mock(DriveStorage::class);
        $driveStorage->shouldReceive('targetForUpload')
            ->once()
            ->andReturn(new DriveTarget($poolAccess, 'folder-pool', 'res-1'));
        $driveStorage->shouldReceive('release')->once()->with('res-1');
        $driveStorage->shouldReceive('targetForUpload')
            ->once()
            ->andReturn(new DriveTarget($tenantAccess, 'folder-tenant', null));
        $driveStorage->shouldReceive('release')->once()->with(null);

        $storage = $this->makeStorage($driveStorage);
        $file = UploadedFile::fake()->createWithContent('lesson.pdf', '%PDF-1.4 hello');

        $poolPath = $storage->uploadFile($file, $tenant, 'materials', 'lesson.pdf');
        $tenantPath = $storage->uploadFile($file, $tenant, 'materials', 'lesson.pdf');

        $this->assertSame(
            'gdrive://pool/'.self::POOL_ACCOUNT_ID.'/school-alpha/materials/PoolFile_123456.pdf',
            $poolPath,
        );
        $this->assertSame(
            'gdrive://tenant/school-alpha/materials/TenantFile_7890.pdf',
            $tenantPath,
        );
        $this->assertSame('pdf', $storage->extension($poolPath));
        $this->assertSame([], Storage::disk('local')->allFiles());

        Http::assertSent(fn (HttpRequest $req) => str_contains($req->url(), 'uploadType=multipart')
            && str_contains((string) $req->header('Content-Type')[0], 'multipart/related; boundary='));
        Http::assertNotSent(fn (HttpRequest $req) => str_contains($req->url(), '/permissions'));
    }

    public function test_large_file_upload_uses_chunked_resumable_upload_and_writes_zero_local_files(): void
    {
        $sessionUrl = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&upload_id=big1';
        $sixMb = 6 * 1024 * 1024;
        $tmpPath = tempnam(sys_get_temp_dir(), 'sahaba_big_');
        $this->assertNotFalse($tmpPath);
        file_put_contents($tmpPath, str_repeat('A', $sixMb));

        try {
            Http::fake([
                'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=*' => Http::response(
                    '',
                    200,
                    ['Location' => $sessionUrl]
                ),
                $sessionUrl => Http::response(['id' => 'BigDriveFile_001', 'name' => 'materials__big.mp4'], 200),
            ]);

            $tenant = $this->makeTenant();
            $poolAccess = $this->fakeAccess(['kind' => 'pool', 'account_id' => self::POOL_ACCOUNT_ID]);
            $driveStorage = Mockery::mock(DriveStorage::class);
            $driveStorage->shouldReceive('targetForUpload')
                ->once()
                ->andReturn(new DriveTarget($poolAccess, 'folder-pool', 'res-big'));
            $driveStorage->shouldReceive('release')->once()->with('res-big');

            $storage = $this->makeStorage($driveStorage);
            $uploaded = new UploadedFile($tmpPath, 'big.mp4', 'video/mp4', null, true);

            $path = $storage->uploadFile($uploaded, $tenant, 'materials', 'big.mp4');

            $this->assertSame(
                'gdrive://pool/'.self::POOL_ACCOUNT_ID.'/school-alpha/materials/BigDriveFile_001.mp4',
                $path,
            );
            $this->assertSame([], Storage::disk('local')->allFiles());

            Http::assertSent(fn (HttpRequest $req) => $req->method() === 'POST'
                && str_contains($req->url(), 'uploadType=resumable'));
            Http::assertSent(fn (HttpRequest $req) => $req->method() === 'PUT'
                && $req->url() === $sessionUrl
                && ($req->header('Content-Range')[0] ?? '') === 'bytes 0-'.($sixMb - 1).'/'.$sixMb);
            Http::assertNotSent(fn (HttpRequest $req) => str_contains($req->url(), '/permissions'));
        } finally {
            @unlink($tmpPath);
        }
    }

    public function test_put_contents_uploads_csv_to_drive_and_writes_zero_local_files(): void
    {
        Http::fake([
            'https://www.googleapis.com/upload/drive/v3/files*' => Http::response(['id' => 'CsvFile_999'], 200),
        ]);

        $tenant = $this->makeTenant();
        $poolAccess = $this->fakeAccess(['kind' => 'pool', 'account_id' => self::POOL_ACCOUNT_ID]);
        $driveStorage = Mockery::mock(DriveStorage::class);
        $driveStorage->shouldReceive('targetForUpload')
            ->once()
            ->andReturn(new DriveTarget($poolAccess, 'folder-pool', 'res-csv'));
        $driveStorage->shouldReceive('release')->once()->with('res-csv');

        $storage = $this->makeStorage($driveStorage);
        $csv = "\xEF\xBB\xBFname,score\nAli,100\n";
        $path = $storage->putContents($csv, $tenant, 'reports', 'report-1.csv', 'text/csv; charset=UTF-8');

        $this->assertSame(
            'gdrive://pool/'.self::POOL_ACCOUNT_ID.'/school-alpha/reports/CsvFile_999.csv',
            $path,
        );
        $this->assertSame([], Storage::disk('local')->allFiles());
    }

    public function test_stream_response_proxies_drive_bytes_headers_and_returns_null_on_404(): void
    {
        Http::fake([
            'https://www.googleapis.com/drive/v3/files/FileOk_111*' => Http::response(
                'PNG-BYTES-DATA',
                200,
                ['Content-Type' => 'application/octet-stream']
            ),
            'https://www.googleapis.com/drive/v3/files/FileGone_404*' => Http::response('', 404),
        ]);

        $poolAccess = $this->fakeAccess(['kind' => 'pool', 'account_id' => self::POOL_ACCOUNT_ID]);
        $driveStorage = Mockery::mock(DriveStorage::class);
        $driveStorage->shouldReceive('accessFor')
            ->twice()
            ->with(['kind' => 'pool', 'account_id' => self::POOL_ACCOUNT_ID])
            ->andReturn($poolAccess);

        $storage = $this->makeStorage($driveStorage);

        $response = $storage->streamResponse(
            'gdrive://pool/'.self::POOL_ACCOUNT_ID.'/school-alpha/images-courses/FileOk_111.png',
            null,
            'ملف-الدرس.png',
            ['Cache-Control' => 'private, no-store'],
        );

        $this->assertNotNull($response);
        $this->assertSame('image/png', $response->headers->get('Content-Type'));
        $this->assertSame('nosniff', $response->headers->get('X-Content-Type-Options'));
        $cacheControl = (string) $response->headers->get('Cache-Control');
        $this->assertStringContainsString('private', $cacheControl);
        $this->assertStringContainsString('no-store', $cacheControl);
        $this->assertStringStartsWith('attachment; filename="', (string) $response->headers->get('Content-Disposition'));
        $this->assertStringContainsString("filename*=UTF-8''", (string) $response->headers->get('Content-Disposition'));

        ob_start();
        try {
            $response->sendContent();
            $body = (string) ob_get_clean();
        } catch (\Throwable $e) {
            ob_end_clean();
            throw $e;
        }
        $this->assertSame('PNG-BYTES-DATA', $body);

        $missing = $storage->streamResponse(
            'gdrive://pool/'.self::POOL_ACCOUNT_ID.'/school-alpha/images-courses/FileGone_404.png',
        );
        $this->assertNull($missing);
    }

    public function test_delete_calls_drive_delete_and_treats_404_idempotently(): void
    {
        Http::fake([
            'https://www.googleapis.com/drive/v3/files/FileDel_1*' => Http::response('', 204),
            'https://www.googleapis.com/drive/v3/files/FileDel_2*' => Http::response('', 404),
        ]);

        $poolAccess = $this->fakeAccess(['kind' => 'pool', 'account_id' => self::POOL_ACCOUNT_ID]);
        $driveStorage = Mockery::mock(DriveStorage::class);
        $driveStorage->shouldReceive('accessFor')
            ->twice()
            ->with(['kind' => 'pool', 'account_id' => self::POOL_ACCOUNT_ID])
            ->andReturn($poolAccess);

        $storage = $this->makeStorage($driveStorage);

        $storage->delete('gdrive://pool/'.self::POOL_ACCOUNT_ID.'/school-alpha/materials/FileDel_1.pdf');
        $storage->delete('gdrive://pool/'.self::POOL_ACCOUNT_ID.'/school-alpha/materials/FileDel_2.pdf');

        Http::assertSentCount(2);
        Http::assertSent(fn (HttpRequest $req) => $req->method() === 'DELETE'
            && str_contains($req->url(), '/drive/v3/files/FileDel_1'));
        Http::assertSent(fn (HttpRequest $req) => $req->method() === 'DELETE'
            && str_contains($req->url(), '/drive/v3/files/FileDel_2'));
    }

    public function test_is_owned_drive_path_validates_tenant_category_and_blocks_traversal(): void
    {
        $storage = $this->makeStorage(Mockery::mock(DriveStorage::class));

        $validPool = 'gdrive://pool/'.self::POOL_ACCOUNT_ID.'/school-alpha/images-courses/AbCd1234.png';
        $validTenant = 'gdrive://tenant/school-alpha/images-logo/ZyXw9876.webp';

        $this->assertTrue($storage->isOwnedDrivePath($validPool, 'school-alpha', 'images-'));
        $this->assertTrue($storage->isOwnedDrivePath($validTenant, 'school-alpha', 'images-'));

        $this->assertFalse($storage->isOwnedDrivePath($validPool, 'school-beta', 'images-'));
        $this->assertFalse($storage->isOwnedDrivePath($validPool, 'school-alpha', 'proofs'));
        $this->assertFalse($storage->isOwnedDrivePath('gdrive://tenant/school-alpha/../secrets/AbCd1234.png', 'school-alpha'));
        $this->assertFalse($storage->isOwnedDrivePath('gdrive://invalid/format', 'school-alpha'));
    }

    public function test_missing_drive_connection_throws_and_writes_zero_local_files(): void
    {
        $driveStorage = Mockery::mock(DriveStorage::class);
        $driveStorage->shouldReceive('targetForUpload')
            ->once()
            ->andThrow(new GoogleNotConnectedException('No Google Drive storage is available.'));

        $storage = $this->makeStorage($driveStorage);
        $tenant = $this->makeTenant();
        $file = UploadedFile::fake()->createWithContent('secret.pdf', '%PDF-1.4');

        $this->expectException(GoogleNotConnectedException::class);

        try {
            $storage->uploadFile($file, $tenant, 'materials', 'secret.pdf');
        } finally {
            $this->assertSame([], Storage::disk('local')->allFiles());
        }
    }
}
