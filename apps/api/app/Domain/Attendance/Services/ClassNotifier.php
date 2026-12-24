<?php

namespace App\Domain\Attendance\Services;

use App\Domain\Communication\FanOut\NotificationFanOut;
use App\Domain\Communication\NotificationCatalog;
use App\Models\ClassSession;
use App\Models\SchoolClass;

/** Tells the members of a class about its sessions (queued; the student, their parents or both, per the catalog). */
class ClassNotifier
{
    public function __construct(private readonly NotificationFanOut $fanOut) {}

    public function sessionScheduled(ClassSession $session): void
    {
        $this->about($session, NotificationCatalog::SESSION_SCHEDULED);
    }

    public function sessionCancelled(ClassSession $session): void
    {
        $this->about($session, NotificationCatalog::SESSION_CANCELLED);
    }

    public function sessionMoved(ClassSession $session): void
    {
        $this->about($session, NotificationCatalog::SESSION_RESCHEDULED);
    }

    public function weeklySlotChanged(SchoolClass $class, string $slot): void
    {
        $this->send(NotificationCatalog::SCHEDULE_CHANGED, $class, ['title' => $class->name, 'slot' => $slot]);
    }

    private function about(ClassSession $session, string $event): void
    {
        if ($session->schoolClass) {
            $this->send($event, $session->schoolClass, ['title' => $session->title, 'date' => NotificationCatalog::dateTime($session->starts_at)]);
        }
    }

    /** @param  array<string, scalar|null>  $params */
    private function send(string $event, SchoolClass $class, array $params): void
    {
        $this->fanOut->toStudents($event, $class->activeStudents()->pluck('students.id'), $params, '/student/attendance');
    }
}
