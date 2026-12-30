<?php

/*
| DAC-2: what each platform account may do in the super admin console. Checked by `platform.can:<permission>`.
| `platform_roles.permissions` may replace a role's list; a role unknown here and without a list can do nothing.
*/
return [
    'permissions' => [
        'tenants.view' => 'عرض المؤسسات وأرقامها',
        'tenants.manage' => 'إنشاء المؤسسات وتعديلها وإيقافها وتفعيلها',
        'tenants.delete' => 'مسح بيانات المؤسسات وحذفها نهائياً',
        'access.view' => 'عرض التحكم في الموديولز والصفحات',
        'access.manage' => 'قفل وفتح الموديولز والصفحات وتعديل قوالب الأدوار',
        'support.access' => 'الدخول للدعم الفني',
        'applications.view' => 'عرض طلبات تسجيل المؤسسات',
        'applications.review' => 'قبول ورفض طلبات التسجيل',
        'payments.view' => 'عرض المدفوعات',
        'payments.review' => 'اعتماد ورفض المدفوعات',
        'plans.view' => 'عرض الخطط والفواتير والأسعار',
        'plans.manage' => 'تعديل الخطط والفواتير والأسعار',
        'capacity.view' => 'عرض السعة وطلبات الزيادة',
        'capacity.manage' => 'تعديل السعة والرد على الطلبات',
        'directory.manage' => 'إدارة الدليل العام',
        'storage.manage' => 'إدارة تخزين الفيديوهات',
        'messaging.manage' => 'إدارة واتساب المنصة وإرسال الرسائل',
        'inbox.manage' => 'رسائل التواصل',
        'settings.manage' => 'إعدادات المنصة',
        'audit.view' => 'عرض سجل التدقيق',
    ],

    'roles' => [
        'super_admin' => ['*'],
        'platform_super_admin' => ['*'], // older name of the same role
        'platform_operations' => ['tenants.view', 'tenants.manage', 'access.view', 'support.access', 'applications.view',
            'applications.review', 'capacity.view', 'capacity.manage', 'directory.manage', 'storage.manage', 'inbox.manage', 'audit.view'],
        'platform_support' => ['tenants.view', 'access.view', 'support.access', 'inbox.manage', 'audit.view'],
        'platform_finance' => ['tenants.view', 'payments.view', 'payments.review', 'plans.view', 'plans.manage', 'capacity.view'],
    ],
];
