'use client';

import { useCan } from '../../../../hooks/useCan';
import React, { useEffect, useState } from 'react';
import { Input } from '../../../../components/ui/input';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Card } from '../../../../components/ui/card';
import { UsersIcon, CheckCircleIcon } from '../../../../components/icons';
import { adminApi, type Branch, type RoleItem, type ParentProfileItem } from '../../../../lib/admin-api';

import { Check, GraduationCap, Presentation, Users, UserPlus } from 'lucide-react';
import { IconBack } from '../../../../components/icons/directional';
import { partial } from '../../../../lib/partial-failure';

import { Select } from '../../../../components/ui/select';
import { useTenantKind } from '../../../../hooks/useTenantKind';

/** ISO-3166 alpha-2: the countries a creator's subscribers most often come from (ADR-012 §3). */
const SUBSCRIBER_COUNTRIES: { code: string; name: string }[] = [
  { code: 'SA', name: 'السعودية' },
  { code: 'EG', name: 'مصر' },
  { code: 'AE', name: 'الإمارات' },
  { code: 'KW', name: 'الكويت' },
  { code: 'QA', name: 'قطر' },
  { code: 'BH', name: 'البحرين' },
  { code: 'OM', name: 'عُمان' },
  { code: 'JO', name: 'الأردن' },
];

export default function NewUserPage() {
  const router = useRouter();
  const kind = useTenantKind();
  // ADR-012: a creator adds subscribers (adults, no parent, no grade, no branch) and assistants.
  const creator = kind.isCreator;
  const allowed = { student: useCan('students.create'), staff: useCan('staff.create'), parent: useCan('parents.create') };
  const [chosen, setPersona] = useState<'student' | 'staff' | 'parent'>('student');
  // Whoever may add only one kind of account starts on that kind.
  const persona = allowed[chosen] ? chosen : allowed.student ? 'student' : allowed.staff ? 'staff' : 'parent';
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // External data
  const [branches, setBranches] = useState<Branch[]>([]);
  const [roles, setRoles] = useState<RoleItem[]>([]);
  const [parentsList, setParentsList] = useState<ParentProfileItem[]>([]);

  useEffect(() => {
    adminApi.getRoles().then(setRoles).catch(partial([]));
    if (creator) return;
    adminApi.getBranches().then(setBranches).catch(partial([]));
    adminApi.getParents({ fields: 'options' }).then((res) => setParentsList(res.parents)).catch(partial([]));
  }, [creator]);

  // Shared form fields
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Student specific
  const [studentCode, setStudentCode] = useState('');
  const [gradeLevel, setGradeLevel] = useState('الصف الأول الثانوي');
  const [studentBranchId, setStudentBranchId] = useState('');
  const [parentMode, setParentMode] = useState<'existing' | 'new'>('new');
  const [selectedParentId, setSelectedParentId] = useState('');
  const [parentName, setParentName] = useState('');
  const [parentPhone, setParentPhone] = useState('');
  const [relationType, setRelationType] = useState('father');

  // Staff specific
  const [staffType, setStaffType] = useState(creator ? 'teaching_assistant' : 'teacher');
  const [country, setCountry] = useState('SA');
  const [selectedRoles, setSelectedRoles] = useState<string[]>([]);
  const [selectedBranchIds, setSelectedBranchIds] = useState<string[]>([]);
  const [bio, setBio] = useState('');

  // Parent specific
  const [nationalId, setNationalId] = useState('');
  const [address, setAddress] = useState('');

  const handleRoleToggle = (roleName: string) => {
    setSelectedRoles((prev) =>
      prev.includes(roleName) ? prev.filter((r) => r !== roleName) : [...prev, roleName]
    );
  };

  const handleBranchToggle = (branchId: string) => {
    setSelectedBranchIds((prev) =>
      prev.includes(branchId) ? prev.filter((b) => b !== branchId) : [...prev, branchId]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);
    setSubmitting(true);

    try {
      if (persona === 'student' && creator) {
        await adminApi.createStudent({
          name: name.trim(),
          phone: phone.trim() || null,
          email: email.trim() || null,
          password: password.trim() || undefined,
          country,
        });
        setSuccessMessage('انفتح حساب المشترك!');
      } else if (persona === 'student') {
        if (parentMode === 'existing') {
          if (!selectedParentId) {
            throw new Error('اختار ولي الأمر من القائمة.');
          }
          await adminApi.createStudent({
            name: name.trim(),
            phone: phone.trim() || null,
            email: email.trim() || null,
            password: password.trim() || undefined,
            student_code: studentCode.trim() || null,
            grade_level: gradeLevel || null,
            branch_id: studentBranchId || null,
            parent_id: selectedParentId,
            relation_type: relationType,
          });
        } else {
          if (!parentName.trim() || !parentPhone.trim()) {
            throw new Error('لازم تكتب اسم ولي الأمر ورقم جواله عشان ينربط بالطالب.');
          }
          await adminApi.createStudent({
            name: name.trim(),
            phone: phone.trim() || null,
            email: email.trim() || null,
            password: password.trim() || undefined,
            student_code: studentCode.trim() || null,
            grade_level: gradeLevel || null,
            branch_id: studentBranchId || null,
            parent_name: parentName.trim(),
            parent_phone: parentPhone.trim(),
            relation_type: relationType,
          });
        }
        setSuccessMessage('انفتح حساب الطالب وانربط ولي أمره!');
      } else if (persona === 'staff') {
        if (!email.trim()) {
          throw new Error('الإيميل لازم للمعلمين والإداريين.');
        }
        await adminApi.createStaff({
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim() || null,
          password: password.trim() || undefined,
          staff_type: staffType,
          roles: selectedRoles,
          branch_ids: selectedBranchIds,
          bio: bio.trim() || null,
        });
        setSuccessMessage('انفتح الحساب وتحددت أدواره!');
      } else if (persona === 'parent') {
        if (!phone.trim()) {
          throw new Error('رقم الجوال لازم لحساب ولي الأمر.');
        }
        await adminApi.createParent({
          name: name.trim(),
          phone: phone.trim(),
          email: email.trim() || null,
          password: password.trim() || undefined,
          national_id: nationalId.trim() || null,
          address: address.trim() || null,
        });
        setSuccessMessage('انفتح حساب ولي الأمر!');
      }

      setTimeout(() => {
        router.push('/admin/users');
      }, 1500);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'ما قدرنا نفتح الحساب. تأكد من البيانات وجرّب مرة ثانية.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Header */}
      <div>
        <div className="flex items-center gap-2 mb-1">
          <Link href="/admin/users" className="text-xs text-secondary hover:text-fg">
            <IconBack size={16} /> ارجع إلى {kind.usersPage}
          </Link>
        </div>
        <h1 className="text-2xl font-bold text-fg tracking-tight flex items-center gap-2">
          <UsersIcon size={24} className="text-primary" />
          {creator ? 'إضافة مشترك جديد' : 'إضافة مستخدم جديد'}
        </h1>
        <p className="text-sm text-secondary mt-1">
          {creator ? 'عبّ بيانات المشترك، وبيوصله حسابه على إيميله أو جواله.' : 'اختار نوع الحساب وعبّ بياناته، ونعطيه الصلاحيات المناسبة.'}
        </p>
      </div>

      {/* Success banner */}
      {successMessage && (
        <div className="p-4 rounded-lg bg-primary/10 border border-primary/20 text-primary-subtle-fg text-xs flex items-center gap-2 animate-in fade-in">
          <CheckCircleIcon size={18} />
          <span>{successMessage} نرجعك إلى {kind.usersPage}...</span>
        </div>
      )}

      {/* Error banner */}
      {error && (
        <div className="p-4 rounded-lg bg-danger/10 border border-danger/20 text-danger text-xs animate-in fade-in">
          {error}
        </div>
      )}

      {/* Persona Selection (a creator only adds subscribers) */}
      {!creator && (
      <Card className="p-6">
        <h2 className="text-base font-bold text-fg mb-4">١. وش نوع الحساب؟</h2>
        <div className={`grid grid-cols-1 gap-4 ${creator ? 'sm:grid-cols-2' : 'sm:grid-cols-3'}`}>
          {allowed.student && <button
            type="button"
            onClick={() => setPersona('student')}
            className={`p-4 rounded-xl border text-right transition-all flex flex-col justify-between ${
              persona === 'student'
                ? 'border-primary bg-primary/10 text-fg shadow-md'
                : 'border-border bg-card/60 text-secondary hover:text-fg hover:border-border'
            }`}
          >
            <div className="text-2xl mb-2"><GraduationCap size={24} strokeWidth={1.75} aria-hidden /></div>
            <div>
              <div className="font-bold text-sm text-fg">{kind.learner}</div>
              <div className="text-xs text-secondary mt-0.5">
                {creator ? 'يشترك في محتواك ويتابع دروسه' : 'يدخل المنصة ويتابع حصصه واختباراته'}
              </div>
            </div>
          </button>}

          {allowed.staff && <button
            type="button"
            onClick={() => setPersona('staff')}
            className={`p-4 rounded-xl border text-right transition-all flex flex-col justify-between ${
              persona === 'staff'
                ? 'border-primary bg-primary/10 text-fg shadow-md'
                : 'border-border bg-card/60 text-secondary hover:text-fg hover:border-border'
            }`}
          >
            <div className="text-2xl mb-2"><Presentation size={24} strokeWidth={1.75} aria-hidden /></div>
            <div>
              <div className="font-bold text-sm text-fg">{creator ? 'مساعد' : 'معلم أو إداري'}</div>
              <div className="text-xs text-secondary mt-0.5">
                {creator ? 'يساعدك في إدارة المحتوى والمشتركين' : 'معلم، مساعد، مشرف، محاسب، أو مدير فرع'}
              </div>
            </div>
          </button>}

          {!creator && allowed.parent && (
          <button
            type="button"
            onClick={() => setPersona('parent')}
            className={`p-4 rounded-xl border text-right transition-all flex flex-col justify-between ${
              persona === 'parent'
                ? 'border-primary bg-primary/10 text-fg shadow-md'
                : 'border-border bg-card/60 text-secondary hover:text-fg hover:border-border'
            }`}
          >
            <div className="text-2xl mb-2"><Users size={24} strokeWidth={1.75} aria-hidden /></div>
            <div>
              <div className="font-bold text-sm text-fg">ولي أمر</div>
              <div className="text-xs text-secondary mt-0.5">
                يتابع درجات عياله وحضورهم، ويوصله تنبيه واتساب
              </div>
            </div>
          </button>
          )}
        </div>
      </Card>
      )}

      {/* Main Form */}
      <form onSubmit={handleSubmit}>
        <Card className="p-6 space-y-6">
          <h2 className="text-base font-bold text-fg border-b border-border pb-3">
            {creator ? '١. البيانات الأساسية' : '٢. البيانات الأساسية'}
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-secondary mb-1.5">
                الاسم الكامل *
              </label>
              <input
                aria-label="الاسم الكامل"
                type="text"
                required
                placeholder="مثلاً: أحمد محمد العتيبي"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-xs text-fg placeholder-fg-subtle focus:outline-none focus:border-primary"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-secondary mb-1.5">
                رقم الهاتف {persona === 'parent' ? '*' : '(اختياري)'}
              </label>
              <input
                aria-label="رقم الهاتف"
                type="tel"
                required={persona === 'parent'}
                placeholder="0501234567"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-xs text-fg placeholder-fg-subtle focus:outline-none focus:border-primary font-mono"
                dir="ltr"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-secondary mb-1.5">
                البريد الإلكتروني {persona === 'staff' ? '*' : '(اختياري)'}
              </label>
              <input
                aria-label="البريد الإلكتروني"
                type="email"
                required={persona === 'staff'}
                placeholder="user@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-xs text-fg placeholder-fg-subtle focus:outline-none focus:border-primary font-mono"
                dir="ltr"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-secondary mb-1.5">
                كلمة المرور (اختياري، إذا تركتها فاضية نطلّع وحدة مؤقتة)
              </label>
              <Input
                aria-label="كلمة المرور الأولية"
                type="password"
                placeholder="خلّها فاضية ونطلّعها لك"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
          </div>

          {/* Student Specific Fields */}
          {persona === 'student' && (
            <div className="space-y-4 pt-4 border-t border-border">
              <h2 className="text-base font-bold text-fg">{creator ? '٢. بيانات المشترك' : '٣. بيانات الطالب الدراسية'}</h2>
              {creator && (
                <div className="max-w-xs">
                  <label className="block text-xs font-semibold text-secondary mb-1.5">الدولة</label>
                  <Select className="w-full" aria-label="الدولة" value={country} onChange={(e) => setCountry(e.target.value)}>
                    {SUBSCRIBER_COUNTRIES.map((c) => (
                      <option className="bg-surface text-fg py-1.5" key={c.code} value={c.code}>{c.name}</option>
                    ))}
                  </Select>
                </div>
              )}
              {!creator && (
              <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-secondary mb-1.5">
                    كود الطالب (اختياري، يطلع لحاله)
                  </label>
                  <input
                    aria-label="كود الطالب"
                    type="text"
                    placeholder="STD-2026-001"
                    value={studentCode}
                    onChange={(e) => setStudentCode(e.target.value)}
                    className="w-full bg-background border border-border rounded-lg px-3 py-2 text-xs text-fg placeholder-fg-subtle focus:outline-none focus:border-primary font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-secondary mb-1.5">
                    الصف / المرحلة الدراسية
                  </label>
                  <Select className="w-full"
                    aria-label="الصف / المرحلة الدراسية"
                    value={gradeLevel}
                    onChange={(e) => setGradeLevel(e.target.value)}
                  >
                    <option className="bg-surface text-fg py-1.5" value="الصف الأول الثانوي">الصف الأول الثانوي</option>
                    <option className="bg-surface text-fg py-1.5" value="الصف الثاني الثانوي">الصف الثاني الثانوي</option>
                    <option className="bg-surface text-fg py-1.5" value="الصف الثالث الثانوي">الصف الثالث الثانوي</option>
                    <option className="bg-surface text-fg py-1.5" value="الصف الأول الإعدادي">الصف الأول الإعدادي</option>
                    <option className="bg-surface text-fg py-1.5" value="الصف الثاني الإعدادي">الصف الثاني الإعدادي</option>
                    <option className="bg-surface text-fg py-1.5" value="الصف الثالث الإعدادي">الصف الثالث الإعدادي</option>
                    <option className="bg-surface text-fg py-1.5" value="أخرى">أخرى</option>
                  </Select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-secondary mb-1.5">
                    الفرع
                  </label>
                  <Select className="w-full"
                    aria-label="الفرع"
                    value={studentBranchId}
                    onChange={(e) => setStudentBranchId(e.target.value)}
                  >
                    <option className="bg-surface text-fg py-1.5" value="">بدون فرع (الفرع الرئيسي)</option>
                    {branches.map((b) => (
                      <option className="bg-surface text-fg py-1.5" key={b.id} value={b.id}>
                        {b.name} ({b.code})
                      </option>
                    ))}
                  </Select>
                </div>
              </div>

              {/* Mandatory Parent Link (OD-33) */}
              <div className="p-4 rounded-lg bg-surface border border-border space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border pb-2">
                  <div>
                    <span className="text-xs font-bold text-primary block flex items-center gap-1.5">
                      <UserPlus size={16} strokeWidth={1.75} aria-hidden />
                      ولي أمر الطالب (لازم) *
                    </span>
                    <span className="text-xs text-secondary mt-0.5 block">
                      كل طالب لازم ينربط بولي أمر، عشان توصله تنبيهات الحضور والواجبات والدرجات على الواتساب
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setParentMode('new')}
                      className={`px-2.5 py-1 rounded-sm text-xs font-medium transition-colors ${
                        parentMode === 'new'
                          ? 'bg-primary text-primary-fg'
                          : 'bg-card border border-border text-secondary hover:text-fg'
                      }`}
                    >
                      ولي أمر جديد
                    </button>
                    <button
                      type="button"
                      onClick={() => setParentMode('existing')}
                      className={`px-2.5 py-1 rounded-sm text-xs font-medium transition-colors ${
                        parentMode === 'existing'
                          ? 'bg-primary text-primary-fg'
                          : 'bg-card border border-border text-secondary hover:text-fg'
                      }`}
                    >
                      ولي أمر مسجّل
                    </button>
                  </div>
                </div>

                {parentMode === 'existing' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-secondary mb-1">
                        اختيار ولي الأمر *
                      </label>
                      <Select className="w-full"
                        aria-label="اختيار ولي الأمر"
                        value={selectedParentId}
                        onChange={(e) => setSelectedParentId(e.target.value)}
                        required={parentMode === 'existing'}
                      >
                        <option value="">-- اختار ولي الأمر --</option>
                        {parentsList.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.user.name} ({p.user.phone || 'بدون جوال'})
                          </option>
                        ))}
                      </Select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-secondary mb-1">
                        صلة القرابة
                      </label>
                      <Select className="w-full"
                        aria-label="صلة القرابة"
                        value={relationType}
                        onChange={(e) => setRelationType(e.target.value)}
                      >
                        <option value="father">أب</option>
                        <option value="mother">أم</option>
                        <option value="guardian">ولي أمر / وصي</option>
                      </Select>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-secondary mb-1">
                        اسم ولي الأمر *
                      </label>
                      <input
                        aria-label="اسم ولي الأمر"
                        type="text"
                        required={parentMode === 'new'}
                        placeholder="مثلاً: يوسف الشهري"
                        value={parentName}
                        onChange={(e) => setParentName(e.target.value)}
                        className="w-full bg-background border border-border rounded-lg px-3 py-2 text-xs text-fg placeholder-fg-subtle focus:outline-none focus:border-primary"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-secondary mb-1">
                        جوال ولي الأمر (واتساب) *
                      </label>
                      <input
                        aria-label="هاتف ولي الأمر"
                        type="tel"
                        required={parentMode === 'new'}
                        placeholder="0501234567"
                        value={parentPhone}
                        onChange={(e) => setParentPhone(e.target.value)}
                        className="w-full bg-background border border-border rounded-lg px-3 py-2 text-xs text-fg placeholder-fg-subtle focus:outline-none focus:border-primary font-mono"
                        dir="ltr"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-secondary mb-1">
                        صلة القرابة
                      </label>
                      <Select className="w-full"
                        aria-label="صلة القرابة"
                        value={relationType}
                        onChange={(e) => setRelationType(e.target.value)}
                      >
                        <option value="father">أب</option>
                        <option value="mother">أم</option>
                        <option value="guardian">ولي أمر / وصي</option>
                      </Select>
                    </div>
                  </div>
                )}
              </div>
              </>
              )}
            </div>
          )}

          {/* Staff Specific Fields */}
          {persona === 'staff' && (
            <div className="space-y-4 pt-4 border-t border-border">
              <h2 className="text-base font-bold text-fg">٣. نوع الوظيفة والأدوار</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-secondary mb-1.5">
                    الوظيفة *
                  </label>
                  <Select className="w-full"
                    aria-label="نوع الكادر الوظيفي"
                    value={staffType}
                    onChange={(e) => setStaffType(e.target.value)}
                  >
                    {creator ? (
                      <option className="bg-surface text-fg py-1.5" value="teaching_assistant">مساعد</option>
                    ) : (
                      <>
                        <option className="bg-surface text-fg py-1.5" value="teacher">معلم</option>
                        <option className="bg-surface text-fg py-1.5" value="teaching_assistant">مساعد معلم</option>
                        <option className="bg-surface text-fg py-1.5" value="supervisor">مشرف تربوي</option>
                        <option className="bg-surface text-fg py-1.5" value="finance">مسؤول مالي</option>
                        <option className="bg-surface text-fg py-1.5" value="admin">مدير إداري</option>
                      </>
                    )}
                  </Select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-secondary mb-1.5">
                    نبذة
                  </label>
                  <input
                    aria-label="نبذة"
                    type="text"
                    placeholder="معلم أول لغة عربية وخبير مناهج..."
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    className="w-full bg-background border border-border rounded-lg px-3 py-2 text-xs text-fg placeholder-fg-subtle focus:outline-none focus:border-primary"
                  />
                </div>
              </div>

              {/* Roles Selection */}
              <div>
                <label className="block text-xs font-semibold text-secondary mb-2">
                  الأدوار
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {roles.map((r) => {
                    const isChecked = selectedRoles.includes(r.name);
                    return (
                      <button
                        type="button"
                        key={r.id}
                        onClick={() => handleRoleToggle(r.name)}
                        className={`p-2.5 rounded-xl border text-right text-xs transition-colors flex items-center justify-between ${
                          isChecked
                            ? 'bg-warning/10 border-warning/30 text-warning'
                            : 'bg-background border-border text-secondary hover:text-fg'
                        }`}
                      >
                        <span className="font-medium">{r.display_name}</span>
                        <span>{isChecked ? <Check size={16} strokeWidth={1.75} aria-hidden /> : '+'}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Branch Assignment */}
              {branches.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-secondary mb-2">
                    الفروع اللي يشتغل فيها
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {branches.map((b) => {
                      const isChecked = selectedBranchIds.includes(b.id);
                      return (
                        <button
                          type="button"
                          key={b.id}
                          onClick={() => handleBranchToggle(b.id)}
                          className={`p-2.5 rounded-xl border text-right text-xs transition-colors flex items-center justify-between ${
                            isChecked
                              ? 'bg-primary/10 border-primary/30 text-primary-subtle-fg'
                              : 'bg-background border-border text-secondary hover:text-fg'
                          }`}
                        >
                          <span>{b.name}</span>
                          <span>{isChecked ? <Check size={16} strokeWidth={1.75} aria-hidden /> : '+'}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Parent Specific Fields */}
          {persona === 'parent' && (
            <div className="space-y-4 pt-4 border-t border-border">
              <h2 className="text-base font-bold text-fg">٣. بيانات هوية ولي الأمر</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-secondary mb-1.5">
                    رقم الهوية
                  </label>
                  <input
                    aria-label="رقم الهوية"
                    type="text"
                    placeholder="29801011234567"
                    value={nationalId}
                    onChange={(e) => setNationalId(e.target.value)}
                    className="w-full bg-background border border-border rounded-lg px-3 py-2 text-xs text-fg placeholder-fg-subtle focus:outline-none focus:border-primary font-mono"
                    dir="ltr"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-secondary mb-1.5">
                    العنوان
                  </label>
                  <input
                    aria-label="العنوان"
                    type="text"
                    placeholder="الرياض، حي العليا"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="w-full bg-background border border-border rounded-lg px-3 py-2 text-xs text-fg placeholder-fg-subtle focus:outline-none focus:border-primary"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Submit Buttons */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-border">
            <Link
              href="/admin/users"
              className="px-4 py-2 rounded-lg text-xs font-medium text-secondary hover:text-fg transition-colors"
            >
              إلغاء
            </Link>
            <button
              type="submit"
              disabled={submitting || !name.trim()}
              className="px-6 py-2.5 rounded-lg text-xs font-semibold bg-primary hover:bg-primary-hover text-primary-fg transition-all shadow-lg shadow-primary/30 disabled:opacity-50"
            >
              {submitting ? 'نفتح الحساب...' : 'احفظ وافتح الحساب'}
            </button>
          </div>
        </Card>
      </form>
    </div>
  );
}
