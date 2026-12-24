<?php

namespace App\Domain\Dashboard\Services;

use App\Domain\Dashboard\Contracts\DashboardSection;
use App\Domain\Dashboard\Sections\CoursesSection;
use App\Domain\Dashboard\Sections\GradingSection;
use App\Domain\Dashboard\Sections\PackagesSection;
use App\Domain\Dashboard\Sections\PaymentsSection;
use App\Domain\Dashboard\Sections\RegistrationsSection;
use App\Domain\Dashboard\Sections\SessionsSection;
use App\Domain\Dashboard\Sections\StudentsSection;
use App\Domain\Dashboard\Sections\UpcomingMeetingsSection;
use App\Domain\Dashboard\Sections\UpcomingSessionsSection;
use Illuminate\Contracts\Container\Container;

/**
 * The dashboard sections, in response order. A new section is one class implementing DashboardSection plus
 * one line here; the service, controller and route do not change.
 */
class DashboardSectionRegistry
{
    /** @var list<class-string<DashboardSection>> */
    private const SECTIONS = [
        StudentsSection::class,
        CoursesSection::class,
        PaymentsSection::class,
        PackagesSection::class,
        SessionsSection::class,
        UpcomingSessionsSection::class,
        GradingSection::class,
        UpcomingMeetingsSection::class,
        RegistrationsSection::class,
    ];

    public function __construct(private readonly Container $container) {}

    /** @return list<string> */
    public function keys(): array
    {
        return array_map(fn (DashboardSection $section) => $section->key(), $this->all());
    }

    /** @return list<DashboardSection> */
    public function all(): array
    {
        return array_map(fn (string $class) => $this->container->make($class), self::SECTIONS);
    }
}
