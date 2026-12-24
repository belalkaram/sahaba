<?php

return [
    // DAC-3: enforce = refuse closed pages; report = log what would be refused; off = skip the check.
    'gate_mode' => env('ACCESS_GATE_MODE', 'enforce'),

    // Largest stored policy for one scope, in bytes. It travels with the tenant on every request.
    'max_rules_bytes' => 16384,

    // Minutes a password confirmation in the super admin console stays valid.
    'confirm_minutes' => 15,
];
