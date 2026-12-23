<?php

namespace App\Domain\Media\Services;

use App\Domain\Integrations\Google\Drive\TenantFileStorage;
use App\Models\Tenant;
use App\Tenancy\TenantContext;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Str;

/**
 * Stores course covers, teacher photos, question images, and tenant logos.
 * New uploads go strictly to Google Drive (via TenantFileStorage) and are only ever served
 * through controllers that check visibility — never by raw path or public Drive links.
 */
class ProfileImageService
{
    public const DISK = 'local';

    public const MAX_KB = 3072;

    public const MIMES = 'jpg,jpeg,png,webp';

    public function __construct(
        private readonly TenantFileStorage $files,
        private readonly TenantContext $context,
    ) {}

    public function store(UploadedFile $file, string $tenantSlug, string $kind, ?string $previous = null): string
    {
        $tenant = $this->context->getTenant() ?? Tenant::query()->where('slug', $tenantSlug)->firstOrFail();
        $extension = $file->guessExtension() ?: 'jpg';
        $path = $this->files->uploadFile(
            $file,
            $tenant,
            'images-'.$kind,
            legacyDisk: self::DISK,
            legacyDir: 'tenants/'.$tenantSlug.'/images/'.$kind,
            legacyFilename: Str::uuid()->toString().'.'.$extension,
        );

        $this->delete($previous, $tenantSlug);

        return $path;
    }

    public function delete(?string $path, string $tenantSlug): void
    {
        if ($this->isOwnedPath($path, $tenantSlug)) {
            $this->files->delete($path, $this->context->getTenant(), self::DISK);
        }
    }

    /** A stored path is only trusted when it belongs to this tenant's image namespace. */
    public function isOwnedPath(?string $path, string $tenantSlug): bool
    {
        if (! is_string($path)) {
            return false;
        }

        if ($this->files->isDrivePath($path)) {
            return $this->files->isOwnedDrivePath($path, $tenantSlug, 'images-');
        }

        return str_starts_with($path, 'tenants/'.$tenantSlug.'/images/')
            && ! str_contains($path, '..');
    }

    public function response(?string $path, string $tenantSlug, bool $private = false)
    {
        if (! $this->isOwnedPath($path, $tenantSlug)) {
            return null;
        }

        return $this->files->streamResponse(
            $path,
            $this->context->getTenant(),
            downloadFilename: null,
            extraHeaders: [
                'Cache-Control' => $private ? 'private, no-store' : 'public, max-age=300',
                'X-Content-Type-Options' => 'nosniff',
            ],
            legacyDisk: self::DISK,
        );
    }
}
