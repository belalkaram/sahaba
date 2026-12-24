<?php

namespace App\Domain\Billing\ValueObjects;

class ContentAccessDecision
{
    public function __construct(
        public readonly bool $allowed,
        public readonly string $reason = 'ok',
        public readonly array $requiredPackageIds = []
    ) {}

    public static function allow(): self
    {
        return new self(allowed: true, reason: 'ok', requiredPackageIds: []);
    }

    public static function deny(string $reason, array $requiredPackageIds = []): self
    {
        return new self(allowed: false, reason: $reason, requiredPackageIds: $requiredPackageIds);
    }

    public function isAllowed(): bool
    {
        return $this->allowed;
    }

    /** The lesson exists for this student but its time or its turn has not come: buying a package changes nothing. */
    public function isLessonLocked(): bool
    {
        return in_array($this->reason, ['not_open_yet', 'closed', 'previous_unit', 'draft'], true);
    }

    public function errorCode(): string
    {
        return $this->isLessonLocked() ? 'LESSON_LOCKED' : 'ACCESS_REQUIRES_SUBSCRIPTION';
    }

    public function message(): string
    {
        return match ($this->reason) {
            'not_open_yet' => 'هذا الدرس ما فتح للحين.',
            'closed' => 'انتهت مدة إتاحة هذا الدرس.',
            'previous_unit' => 'خلّص دروس الوحدة اللي قبل عشان تفتح لك هذه الوحدة.',
            'draft' => 'هذا الدرس مو منشور.',
            default => 'هذا الدرس يحتاج اشتراك ساري.',
        };
    }

    public function toArray(): array
    {
        return [
            'allowed' => $this->allowed,
            'reason' => $this->reason,
            'required_package_ids' => $this->requiredPackageIds,
        ];
    }
}
