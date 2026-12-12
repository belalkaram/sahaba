<?php

namespace Database\Seeders;

use App\Models\Tenant;
use App\Tenancy\TenantProvisioningService;
use Illuminate\Database\Seeder;

/**
 * Demo content-creator account for the /login/demo page (dev databases only).
 * Provisions a `content_creator` tenant through the real provisioning service, so roles,
 * modules and forced-off features match a creator who signed up for real.
 * Idempotent: does nothing when the demo creator tenant already exists.
 */
class DemoCreatorSeeder extends Seeder
{
    public const SLUG = 'creator-demo';

    public const EMAIL = 'creator@creator-demo.edu';

    public const PASSWORD = 'password123';

    public function run(): void
    {
        if (Tenant::where('slug', self::SLUG)->exists()) {
            return;
        }

        app(TenantProvisioningService::class)->provision([
            'name' => 'منصة صانع المحتوى التجريبية',
            'slug' => self::SLUG,
            'type' => 'content_creator',
            'city' => 'الرياض',
            'owner' => [
                'name' => 'صانع محتوى تجريبي',
                'email' => self::EMAIL,
                'phone' => '+966500000007',
                'password' => self::PASSWORD,
            ],
        ], 'system');
    }
}
