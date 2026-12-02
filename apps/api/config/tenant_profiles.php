<?php

return [
    /*
    |--------------------------------------------------------------------------
    | Tenant Archetypes & Profiles (OD-23, OD-24, ADR-002)
    |--------------------------------------------------------------------------
    */
    'types' => [
        'individual_teacher' => [
            'label' => 'معلم مستقل',
            'requires_organization_kind' => false,
            'roles' => ['owner', 'assistant', 'student', 'parent'],
            // G-2: the owner *is* the teacher here (OD-36), and the teacher reviews package payments
            // (OD-34 / PAY-REV-2). Organization owners stay read-only. Applied by RoleSynchronizer.
            'role_overrides' => [
                'owner' => [
                    'payments.approve' => 'tenant',
                    'payments.reject' => 'tenant',
                ],
            ],
            'labels' => [
                'branches' => 'أماكن التدريس والقاعات',
            ],
            'default_services' => ['online', 'offline'],
        ],
        'organization' => [
            'label' => 'مؤسسة تعليمية',
            'requires_organization_kind' => true,
            'allowed_kinds' => ['center', 'academy', 'school', 'institute'],
            'roles' => [
                'owner',
                'center_admin',
                'branch_manager',
                'teacher',
                'assistant',
                'finance',
                'student',
                'parent',
            ],
            'labels' => [
                'branches' => 'الفروع والقاعات',
            ],
            'default_services' => ['online', 'offline'],
        ],
    ],

    /*
    |--------------------------------------------------------------------------
    | Service Bundles (OD-31)
    |--------------------------------------------------------------------------
    |
    | Every name in `modules` MUST be a key of `authorization.modules`: these are
    | the rows written to `tenant_features` and checked by `tenant.module:<key>`.
    | (Before 2026-12-02 they held other names, so `assessment` and `parents`
    | were written as disabled for every tenant created with services — G-1.)
    | `TenantProfilesIntegrityTest` keeps them aligned.
    |
    */
    'services' => [
        'online' => [
            'label' => 'التعليم الأونلاين',
            'description' => 'المقررات، الفيديوهات، الحصص المباشرة، التقييمات والاختبارات الرقمية',
            'modules' => ['online', 'assessment'],
        ],
        'offline' => [
            'label' => 'التعليم الحضوري (الأوفلاين)',
            'description' => 'الفصول، الحصص، رصد الحضور بالـQR، القاعات والمقرات، المساعدين',
            'modules' => ['offline'],
        ],
        'core' => [
            'label' => 'النظام الأساسي',
            // credentials: a student = a code, online or offline (OD-38). parents: every student has a parent (OD-33).
            'modules' => ['core', 'billing', 'analytics', 'credentials', 'parents'],
        ],
    ],
];
