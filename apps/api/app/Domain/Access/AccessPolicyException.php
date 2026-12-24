<?php

namespace App\Domain\Access;

/** A refused change: `code` for the client, the Arabic message for the person, 409 or 422. */
class AccessPolicyException extends \RuntimeException
{
    public function __construct(public readonly string $errorCode, string $message, public readonly int $status = 422, public readonly array $details = [])
    {
        parent::__construct($message);
    }
}
