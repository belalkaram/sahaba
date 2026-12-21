'use client';

import { relationLabel } from '../../../../lib/user-links';
import React, { useEffect, useState, use } from 'react';
import Link from 'next/link';
import { Card } from '../../../../components/ui/card';
import { Badge } from '../../../../components/ui/badge';
import { Button } from '../../../../components/ui/button';
import { Input } from '../../../../components/ui/input';
import { Modal } from '../../../../components/ui/modal';
import { DataState } from '../../../../components/ui/data-state';
import { UsersIcon, ShieldIcon, CheckCircleIcon, CreditCardIcon } from '../../../../components/icons';
import { adminApi, type UserDetail, type RoleItem } from '../../../../lib/admin-api';
import { IdentityLinkPanel } from '../../../../features/identity/components/identity-link-panel';
import { StudentAccessPanel } from '../../../../features/packages/components/student-access-panel';

import { Check, KeyRound, X } from 'lucide-react';
import { IconBack } from '../../../../components/icons/directional';
import { formatDate } from '../../../../lib/format';
import { partial } from '../../../../lib/partial-failure';
import { DatePicker } from '../../../../components/ui/date-picker';
import { useToast } from '../../../../components/ui/toast';

export default function UserDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const toast = useToast();

  const [user, setUser] = useState<UserDetail | null>(null);
  const [effectivePermissions, setEffectivePermissions] = useState<string[]>([]);
  const [allRoles, setAllRoles] = useState<RoleItem[]>([]);
  const [userRoles, setUserRoles] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Password reset state
  const [tempPassword, setTempPassword] = useState<string | null>(null);
  const [isResettingPassword, setIsResettingPassword] = useState(false);

  // Role saving state
  const [savingRoles, setSavingRoles] = useState(false);
  const [roleSaveSuccess, setRoleSaveSuccess] = useState(false);

  const loadUserData = async () => {
    try {
      setLoading(true);
      setError(null);
      const [userData, permissionsData, rolesData, userRolesData] = await Promise.all([
        adminApi.getUser(id),
        adminApi.getUserEffectivePermissions(id).catch(partial(({ effective_permissions: [] }))),
        adminApi.getRoles().catch(partial([])),
        adminApi.getUserRoles(id).catch(partial(({ roles: [] }))),
      ]);

      setUser(userData);
      setEffectivePermissions(permissionsData.effective_permissions);
      setAllRoles(rolesData);
      setUserRoles(userRolesData.roles.map((r) => r.name));

    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'ما قدرنا نحمّل بيانات المستخدم');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUserData();
  }, [id]);

  const handleResetPassword = async () => {
    setIsResettingPassword(true);
    setTempPassword(null);
    try {
      const res = await adminApi.resetPassword(id);
      setTempPassword(res.temporary_password);
      toast.success('تم إصدار كلمة مرور مؤقتة');
    } catch (err: unknown) {
      toast.fromError(err, 'ما قدرنا نغيّر كلمة المرور');
    } finally {
      setIsResettingPassword(false);
    }
  };

  const handleToggleRole = (roleName: string) => {
    setUserRoles((prev) =>
      prev.includes(roleName) ? prev.filter((r) => r !== roleName) : [...prev, roleName]
    );
  };

  const handleSaveRoles = async () => {
    setSavingRoles(true);
    setRoleSaveSuccess(false);
    try {
      // The page tracks role names; the API takes ids. Refuse to save if any name is unknown, so a failed
      // roles load can never wipe the user's roles.
      const roleIds = userRoles.map((name) => allRoles.find((r) => r.name === name)?.id);
      if (roleIds.some((roleId) => !roleId)) {
        throw new Error('قائمة الأدوار ما تحمّلت كاملة، حدّث الصفحة وجرّب مرة ثانية');
      }
      await adminApi.updateUserRoles(id, roleIds as string[]);
      setRoleSaveSuccess(true);
      const permRes = await adminApi.getUserEffectivePermissions(id);
      setEffectivePermissions(permRes.effective_permissions);
      setTimeout(() => setRoleSaveSuccess(false), 3000);
      toast.success('تم حفظ الأدوار بنجاح');
    } catch (err: unknown) {
      toast.fromError(err, 'ما قدرنا نحفظ الأدوار');
    } finally {
      setSavingRoles(false);
    }
  };

  if (loading) {
    return (
      <div className="py-12">
        <DataState state="loading" message="نجيب ملف المستخدم..." />
      </div>
    );
  }

  if (error || !user) {
    return (
      <div className="py-12">
        <DataState state="error" message={error || 'المستخدم مو موجود'} onRetry={loadUserData} />
      </div>
    );
  }

  const personaArabic: Record<string, string> = {
    student: 'طالب',
    staff: 'معلم أو إداري',
    parent: 'ولي أمر',
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Header */}
      <div>
        <div className="flex items-center gap-2 mb-2">
          <Link href="/admin/users" className="text-xs text-secondary hover:text-fg">
            
 <IconBack size={16} /> ارجع للمستخدمين
 </Link>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="h-14 w-14 rounded-lg bg-primary/20 border border-primary/30 flex items-center justify-center text-primary font-bold text-2xl">
              {user.name.charAt(0)}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-bold text-fg tracking-tight">{user.name}</h1>
                <Badge variant={user.status === 'active' ? 'success' : 'danger'}>
                  {user.status === 'active' ? 'نشط' : 'موقوف'}
                </Badge>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-card border border-border text-secondary">
                  {personaArabic[user.persona] || user.persona}
                </span>
              </div>
              <p className="text-xs text-secondary mt-1 font-mono">
                رقم الحساب: {user.id} • تاريخ التسجيل: {formatDate(user.created_at)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleResetPassword}
              disabled={isResettingPassword}
              className="px-3 py-2 bg-warning/10 border border-warning/20 hover:bg-warning/20 text-warning rounded-md text-xs font-semibold transition-colors disabled:opacity-50"
            >
              {isResettingPassword ? 'نطلّعها...' : <><KeyRound size={16} strokeWidth={1.75} aria-hidden /> كلمة مرور جديدة</>}
            </button>
          </div>
        </div>
      </div>

      {/* Temporary Password Notification */}
      {tempPassword && (
        <div className="p-4 rounded-lg bg-warning/10 border border-warning/30 text-fg space-y-2 animate-in fade-in">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-warning">
              
 <KeyRound size={16} strokeWidth={1.75} aria-hidden /> هذي كلمة مرور مؤقتة تقدر تستخدمها:
 </span>
            <button onClick={() => setTempPassword(null)} className="text-xs text-secondary hover:text-fg">
              
 <X size={16} strokeWidth={1.75} aria-hidden /> إغلاق
 </button>
          </div>
          <div className="p-3 bg-background rounded-sm border border-border flex items-center justify-between">
            <span className="font-mono text-base font-bold text-warning select-all">{tempPassword}</span>
            <button
              onClick={() => {
                navigator.clipboard?.writeText(tempPassword);
                toast.success('انتسخت كلمة المرور');
              }}
              className="text-xs px-2.5 py-1 bg-card border border-border rounded-xs text-secondary hover:text-fg"
            >
              نسخ
            </button>
          </div>
        </div>
      )}

      {/* Grid: Profile Details & Roles */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Profile & Academic Info */}
        <div className="space-y-6 lg:col-span-1">
          {/* Contact & Identity */}
          <Card className="p-5 space-y-4">
            <h2 className="text-sm font-bold text-fg border-b border-border pb-2 flex items-center gap-2">
              <UsersIcon size={16} className="text-primary" />
              البيانات والتواصل
            </h2>

            <div className="space-y-2.5 text-xs">
              <div>
                <span className="text-secondary block">البريد الإلكتروني:</span>
                <span className="text-fg font-mono">{user.email || 'مو مسجّل'}</span>
              </div>
              <div>
                <span className="text-secondary block">رقم الهاتف:</span>
                <span className="text-fg font-mono" dir="ltr">{user.phone || 'مو مسجّل'}</span>
              </div>
              <div>
                <span className="text-secondary block">الفرع:</span>
                <span className="text-fg font-medium">
                  {user.branch?.name ? `${user.branch.name} (${user.branch.code})` : 'الفرع الرئيسي'}
                </span>
              </div>
              {user.persona === 'student' && user.student && (
                <>
                  <div className="pt-2 border-t border-border">
                    <span className="text-secondary block">كود الطالب:</span>
                    <span className="text-primary font-mono font-bold text-sm">
                      {user.student.student_code}
                    </span>
                  </div>
                  <div>
                    <span className="text-secondary block">الصف الدراسي:</span>
                    <span className="text-fg">{user.student.grade_level || 'غير محدد'}</span>
                  </div>
                </>
              )}
              {user.persona === 'staff' && user.staff && (
                <div className="pt-2 border-t border-border">
                  <span className="text-secondary block">الوظيفة:</span>
                  <span className="text-warning font-medium">{user.staff.staff_type}</span>
                </div>
              )}
              {user.persona === 'parent' && user.parent && (
                <div className="pt-2 border-t border-border">
                  <span className="text-secondary block">رقم الهوية:</span>
                  <span className="text-fg font-mono">{user.parent.national_id || 'مو مسجّل'}</span>
                </div>
              )}
            </div>
          </Card>

          {/* Associations (Children or Parents) */}
          {user.persona === 'student' && user.parents && user.parents.length > 0 && (
            <Card className="p-5 space-y-3">
              <h2 className="text-sm font-bold text-fg border-b border-border pb-2">
                أولياء الأمور المربوطين
              </h2>
              <div className="space-y-2">
                {user.parents.map((p) => (
                  <div key={p.id} className="p-2.5 rounded-sm bg-background border border-border text-xs">
                    <div className="font-semibold text-fg">{p.name} <span className="font-normal text-secondary">({relationLabel(p.relation_type)})</span></div>
                    <div className="text-secondary text-xs font-mono mt-0.5">{p.phone || '—'}</div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {user.persona === 'parent' && user.children && user.children.length > 0 && (
            <Card className="p-5 space-y-3">
              <h2 className="text-sm font-bold text-fg border-b border-border pb-2">
                العيال المربوطين بهذا الحساب
              </h2>
              <div className="space-y-2">
                {user.children.map((c) => (
                  <div key={c.id} className="p-2.5 rounded-sm bg-background border border-border text-xs flex justify-between items-center">
                    <div>
                      <div className="font-semibold text-fg">{c.name}</div>
                      <div className="text-primary font-mono text-xs">{c.student_code}</div>
                    </div>
                    {c.user_id && (
                      <Link href={`/admin/users/${c.user_id}`} className="text-xs text-secondary hover:text-fg">
                        عرض
                      </Link>
                    )}
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>

        {/* Right Column: Roles & Effective Permissions */}
        <div className="space-y-6 lg:col-span-2">
          {/* Roles Assignment Card */}
          <Card className="p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h2 className="text-sm font-bold text-fg flex items-center gap-2">
                  <ShieldIcon size={16} className="text-warning" />
                  أدوار المستخدم
                </h2>
                <p className="text-xs text-secondary mt-0.5">
                  كل دور يعطي المستخدم مجموعة صلاحيات جاهزة.
                </p>
              </div>
              <button
                onClick={handleSaveRoles}
                disabled={savingRoles}
                className="px-4 py-2 bg-primary hover:bg-primary-hover text-primary-fg rounded-md text-xs font-semibold shadow-md transition-all disabled:opacity-50"
              >
                {savingRoles ? 'نحفظ...' : 'احفظ الأدوار'}
              </button>
            </div>

            {roleSaveSuccess && (
              <div className="p-2.5 rounded-sm bg-primary/10 border border-primary/20 text-primary-subtle-fg text-xs flex items-center gap-2">
                <CheckCircleIcon size={14} />
                <span>تحدّثت أدوار المستخدم!</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
              {allRoles.map((role) => {
                const isAssigned = userRoles.includes(role.name);
                return (
                  <button
                    type="button"
                    key={role.id}
                    onClick={() => handleToggleRole(role.name)}
                    className={`p-3 rounded-xl border text-right text-xs transition-all flex flex-col justify-between ${
                      isAssigned
                        ? 'bg-warning/10 border-warning/30 text-warning'
                        : 'bg-background border-border text-secondary hover:text-fg hover:border-border-strong'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span className="font-bold text-fg">{role.display_name}</span>
                      <span className="font-mono text-xs">{isAssigned ? <Check size={16} strokeWidth={1.75} aria-hidden /> : '+'}</span>
                    </div>
                    <span className="text-xs text-secondary mt-1 block">
                      {role.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </Card>

          {/* Effective Permissions (Computed by Backend) */}
          <Card className="p-5 space-y-4">
            <div>
              <h2 className="text-sm font-bold text-fg flex items-center gap-2">
                <ShieldIcon size={16} className="text-primary" />
                صلاحياته الفعلية
              </h2>
              <p className="text-xs text-secondary mt-0.5">
                كل الصلاحيات اللي عنده من كل أدواره.
              </p>
            </div>

            {effectivePermissions.length === 0 ? (
              <p className="text-xs text-secondary py-4 text-center">
                ما عنده صلاحيات حالياً.
              </p>
            ) : (
              <div role="region" aria-label="قائمة الصلاحيات" tabIndex={0} className="flex flex-wrap gap-1.5 max-h-72 overflow-y-auto p-1">
                {effectivePermissions.map((perm) => (
                  <span
                    key={perm}
                    className="px-2.5 py-1 rounded-sm bg-background border border-border text-fg text-xs font-mono"
                  >
                    {perm}
                  </span>
                ))}
              </div>
            )}
          </Card>

          {/* Student Billing & Entitlements Section (R3-4, R3-6) — shared with the staff student profile (F3) */}
          {user.persona === 'student' && user.student && <StudentAccessPanel studentId={user.student.id} />}

          {/* ADR-003: shown only while the platform keeps the global identity open */}
          <IdentityLinkPanel userId={user.id} />
        </div>
      </div>

    </div>
  );
}

