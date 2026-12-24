<?php

namespace App\Domain\Attendance\Services;

use App\Models\SchoolClass;
use Illuminate\Support\Facades\DB;

/** Closes a class without losing anything: the weekly slots stop and the sessions still ahead are cancelled. */
class ClassArchiver
{
    public function archive(SchoolClass $class): void
    {
        DB::connection('tenant')->transaction(function () use ($class) {
            $class->schedules()->update(['is_active' => false]);
            $class->sessions()->where('status', 'scheduled')->where('starts_at', '>', now())->update(['status' => 'cancelled']);
            $class->update(['status' => 'archived']);
        });
    }
}
