<?php

namespace App\Domain\Communication\FanOut;

/**
 * What the ids of a fan-out batch refer to.
 *
 * - Users: the ids are tenant users; everyone gets the same text and link.
 * - Students: the ids are students; each one is routed to the student and/or their parents (OD-33), with the
 *   student's name in the text, exactly like NotificationService::sendToStudent().
 */
enum AudienceType: string
{
    case Users = 'users';
    case Students = 'students';
}
