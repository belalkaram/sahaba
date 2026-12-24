<?php

namespace App\Support;

use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;

/**
 * The academies' local clock (config `attendance.timezone`). Times are stored in UTC: every value this class returns for
 * a query or a column is already UTC, because Eloquent writes a Carbon's own wall time without converting it.
 */
final class AcademyTime
{
    public static function timezone(): string
    {
        return (string) config('attendance.timezone', 'Asia/Riyadh');
    }

    /** Midnight of today, local. */
    public static function today(): CarbonImmutable
    {
        return CarbonImmutable::now(self::timezone())->startOfDay();
    }

    /** The local calendar date of a `Y-m-d` string (any time part is dropped). */
    public static function date(string|CarbonInterface $date): CarbonImmutable
    {
        $day = $date instanceof CarbonInterface ? $date->toDateString() : CarbonImmutable::parse($date, self::timezone())->toDateString();

        return CarbonImmutable::parse($day, self::timezone())->startOfDay();
    }

    /** A moment sent by a client: its own offset wins, a time without one is local. */
    public static function parse(string $value): CarbonImmutable
    {
        return CarbonImmutable::parse($value, self::timezone())->utc();
    }

    public static function local(CarbonInterface $moment): CarbonImmutable
    {
        return CarbonImmutable::instance($moment)->setTimezone(self::timezone());
    }

    /** `HH:MM` on a local day, as UTC. */
    public static function at(CarbonImmutable $localDay, string $time): CarbonImmutable
    {
        [$hour, $minute] = array_map('intval', explode(':', $time));

        return $localDay->setTimezone(self::timezone())->setTime($hour, $minute)->utc();
    }

    /** @return array{0: CarbonImmutable, 1: CarbonImmutable} first and last second of a local day, in UTC */
    public static function dayRange(string|CarbonInterface|null $date = null): array
    {
        $day = $date === null ? self::today() : self::date($date);

        return [$day->utc(), $day->endOfDay()->utc()];
    }

    /** A list filter: a bare date means the start (or the end) of that local day. */
    public static function bound(string $value, bool $end = false): CarbonImmutable
    {
        if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $value)) {
            return self::dayRange($value)[$end ? 1 : 0];
        }

        return self::parse($value);
    }
}
