<?php

namespace App\Domain\Identity\Devices;

use RuntimeException;

class DeviceLimitReachedException extends RuntimeException
{
    public function __construct(public readonly int $limit)
    {
        parent::__construct('DEVICE_LIMIT_REACHED');
    }
}
