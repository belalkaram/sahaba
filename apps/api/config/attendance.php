<?php

return [

    /*
    | The clock the academies live by. Weekly schedule times ("17:00") and "today" are in this timezone; everything is
    | stored in UTC (config/app.php).
    */
    'timezone' => env('ATTENDANCE_TIMEZONE', 'Asia/Riyadh'),

    /*
    | A session without an end time accepts attendance for this long after its start.
    */
    'open_ended_hours' => 4,

    /*
    | Used when neither the session nor the academy (brand_settings.attendance_grace_minutes) sets one.
    */
    'default_grace_minutes' => 30,

    /*
    | How long the person who recorded an attendance may take it back. The screen counts down 30 seconds; the rest is for
    | a slow connection.
    */
    'undo_seconds' => 45,

    /*
    | A reopened session stays open this long when the caller does not say.
    */
    'reopen_minutes' => 60,

    /*
    | The automatic closing marks absences (and tells the parents) only for sessions that ended this recently, so the
    | first run on an academy with old forgotten sessions sends nothing.
    */
    'auto_absent_within_hours' => 24,

    /*
    | A make-up is linked to a session missed this many days ago, or to one this many days ahead.
    */
    'makeup_days_back' => 30,
    'makeup_days_ahead' => 7,
];
