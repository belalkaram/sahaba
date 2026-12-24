<?php

namespace App\Domain\Attendance\Exceptions;

use App\Support\ApiResponse;
use Exception;
use Illuminate\Http\JsonResponse;

class AttendanceScanException extends Exception
{
    public function __construct(
        protected string $errorCode,
        string $message,
        protected array $extra = [],
        int $code = 422,
        ?Exception $previous = null
    ) {
        parent::__construct($message, $code, $previous);
    }

    public function getErrorCode(): string
    {
        return $this->errorCode;
    }

    public function getExtra(): array
    {
        return $this->extra;
    }

    /** A refused request is an answer, not an error to log. */
    public function report(): void {}

    public function render(): JsonResponse
    {
        return ApiResponse::error($this->errorCode, $this->getMessage(), (int) $this->getCode() ?: 422, $this->extra);
    }
}
