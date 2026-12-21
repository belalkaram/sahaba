<?php

namespace Tests\Unit;

use App\Models\Tenant;
use PHPUnit\Framework\TestCase;

/**
 * Platform-set hero labels: blanks are dropped so the public page falls back to its defaults.
 */
class TenantPublicLabelsTest extends TestCase
{
    public function test_null_input_stays_null(): void
    {
        $this->assertNull(Tenant::normalizePublicLabels(null));
    }

    public function test_blank_and_whitespace_values_are_dropped(): void
    {
        $this->assertNull(Tenant::normalizePublicLabels(['kind' => '  ', 'city' => '']));
    }

    public function test_values_are_trimmed_and_unknown_keys_ignored(): void
    {
        $this->assertSame(
            ['kind' => 'مركز', 'offline' => 'في المقر'],
            Tenant::normalizePublicLabels(['kind' => ' مركز ', 'offline' => 'في المقر', 'secret' => 'x', 'online' => ' ']),
        );
    }
}
