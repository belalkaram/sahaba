<?php

namespace App\Domain\Attendance\Exceptions;

/** A rule of the attendance domain said no: a stable code, an Arabic reason and the HTTP status to answer with. */
class AttendanceRefused extends AttendanceScanException
{
    /** @param  array<string, mixed>  $extra */
    public function __construct(string $errorCode, string $message, int $status = 422, array $extra = [])
    {
        parent::__construct($errorCode, $message, $extra, $status);
    }

    /** @param  array<string, mixed>  $extra */
    public static function conflict(string $errorCode, string $message, array $extra = []): self
    {
        return new self($errorCode, $message, 409, $extra);
    }
}
