<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Weekly schedule times are Riyadh time, but the generator stored them as if they were UTC, so 17:00 showed as 20:00.
 *
 * Moves only sessions made from a schedule that are still ahead, still `scheduled`, without attendance, and whose stored
 * UTC wall time is exactly the schedule's start time. A moved session no longer matches (Riyadh is UTC+3 all year), so a
 * second run changes nothing. If the right slot already exists, the wrong copy is cancelled, never deleted.
 */
return new class extends Migration
{
    public function up(): void
    {
        $db = DB::connection('tenant');
        $wrong = "s.schedule_id = cs.id
            and s.status = 'scheduled'
            and s.starts_at > ?
            and to_char(s.starts_at, 'HH24:MI') = cs.start_time
            and not exists (select 1 from attendance_records ar where ar.session_id = s.id)";
        $right = "((s.starts_at at time zone 'Asia/Riyadh') at time zone 'UTC')";

        $now = now()->toDateTimeString();
        $db->transaction(function () use ($db, $wrong, $right, $now) {
            $db->statement("update sessions s set status = 'cancelled', updated_at = (now() at time zone 'UTC')
                from class_schedules cs
                where {$wrong}
                  and exists (select 1 from sessions twin where twin.schedule_id = s.schedule_id and twin.id <> s.id and twin.starts_at = {$right})", [$now]);

            $db->statement("update sessions s set
                    starts_at = {$right},
                    ends_at = ((s.ends_at at time zone 'Asia/Riyadh') at time zone 'UTC'),
                    updated_at = (now() at time zone 'UTC')
                from class_schedules cs
                where {$wrong}", [$now]);
        });
    }

    /** The old times were wrong; there is nothing to go back to. */
    public function down(): void {}
};
