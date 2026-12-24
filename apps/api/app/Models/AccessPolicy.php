<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** DAC-3: the exceptions of one scope (whole platform, one tenant type, one tenant). Read through AccessRuleSet. */
class AccessPolicy extends Model
{
    public const PLATFORM = 'platform';

    public const TYPE = 'type';

    public const TENANT = 'tenant';

    protected $fillable = ['scope', 'scope_key', 'rules', 'version'];

    protected $casts = ['rules' => 'array', 'version' => 'integer'];
}
