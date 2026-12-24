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
            // Page names for this type; the super admin may change them per type or tenant (labels in access rules).
            'page_labels' => [
                'admin.dashboard' => 'لوحة المدرس',
                'admin.branches' => 'أماكن التدريس والقاعات',
                'admin.settings' => 'إعداداتي',
            ],
            'requires_organization_kind' => false,
            'roles' => ['owner', 'assistant', 'student', 'parent'],
            // G-2: the owner *is* the teacher here (OD-36), and the teacher reviews package payments
            // (OD-34 / PAY-REV-2). Organization owners stay read-only. Applied by RoleSynchronizer.
            'role_overrides' => [
                'owner' => [
                    'payments.approve' => 'tenant',
                    'payments.reject' => 'tenant',
                    'teachers.view' => null, // null takes a permission away: there is one teacher, the owner
                ],
            ],
            'labels' => [
                'branches' => 'أماكن التدريس والقاعات',
            ],
            'default_services' => ['online', 'offline'],
            'allowed_services' => ['online', 'offline'],
            'forced_disabled_modules' => [],
            'parent_required' => true,
            'learner_profile' => 'school',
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
            'allowed_services' => ['online', 'offline'],
            'forced_disabled_modules' => [],
            'parent_required' => true,
            'learner_profile' => 'school',
        ],
        // ADR-012 / OD-51: freelancers selling videos and files to adults. No parents, no attendance,
        // no classes, no access codes (the creator chooses a device limit instead), online only.
        'content_creator' => [
            'label' => 'صانع محتوى',
            'page_labels' => [
                'admin.dashboard' => 'لوحة صانع المحتوى',
                'staff.courses' => 'المحتوى والدروس',
                'staff.students' => 'المشتركين',
                'admin.capacity' => 'المشتركين والأجهزة',
                'admin.users' => 'إدارة المشتركين',
                'staff.meetings' => 'البث المباشر',
                'student.meetings' => 'البث المباشر',
                'admin.settings' => 'إعدادات حسابي',
                'admin.academic_settings' => 'حد الأجهزة والإعدادات',
                'student.courses' => 'محتواي',
            ],
            'requires_organization_kind' => false,
            'roles' => ['owner', 'assistant', 'student'],
            // The creator reviews the payments for their own content (same rule as G-2).
            'role_overrides' => [
                'owner' => [
                    'payments.approve' => 'tenant',
                    'payments.reject' => 'tenant',
                    'teachers.view' => null,
                ],
                // OD-52 is about teaching assistants. A creator has no attendance to follow, so the creator's
                // assistant keeps helping with the content assigned to them.
                'assistant' => [
                    'enrollments.view' => 'assigned',
                    'courses.view' => 'assigned',
                    'assignments.view' => 'assigned',
                    'assignments.grade' => 'assigned',
                    'assignments.publish' => 'assigned',
                    'exams.view' => 'assigned',
                    'exams.grade' => 'assigned',
                    'registrations.review' => null,
                ],
            ],
            'labels' => [
                'students' => 'المشتركين',
                'courses' => 'المحتوى',
            ],
            'default_services' => ['online'],
            'allowed_services' => ['online'],
            // Never enabled for this type, not even by the super admin.
            'forced_disabled_modules' => ['offline', 'parents', 'credentials'],
            'parent_required' => false,
            'learner_profile' => 'adult',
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
            'description' => 'المواد، الفيديوهات، الحصص المباشرة، التقييمات والاختبارات الرقمية',
            'modules' => ['online', 'assessment'],
        ],
        'offline' => [
            'label' => 'التعليم الأوفلاين',
            'description' => 'الشعب، الحصص، رصد الحضور بالـQR، القاعات والمقرات، المساعدين',
            'modules' => ['offline'],
        ],
        'core' => [
            'label' => 'النظام الأساسي',
            // credentials: a student = a code, online or offline (OD-38). parents: every student has a parent (OD-33).
            'modules' => ['core', 'billing', 'analytics', 'credentials', 'parents'],
        ],
    ],
];
