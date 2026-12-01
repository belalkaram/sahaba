'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import Link from 'next/link';
import { useAuth } from '../../../context/auth-context';
import { staffProfileApi, type StaffPublicProfile } from '../../../lib/education-api';
import { Card } from '../../../components/ui/card';
import { Input } from '../../../components/ui/input';
import { Textarea } from '../../../components/ui/textarea';
import { Switch } from '../../../components/ui/switch';
import { Button } from '../../../components/ui/button';
import { ImageUploader } from '../../../components/ui/image-uploader';
import { PageHeader } from '../../../components/ui/page-header';
import { ErrorState } from '../../../components/ui/error-state';

export default function TeacherProfilePage() {
  const { session, tenant } = useAuth();
  const staffId = session?.profiles?.staff?.id;

  const [profile, setProfile] = useState<StaffPublicProfile | null>(null);
  const [headline, setHeadline] = useState('');
  const [bio, setBio] = useState('');
  const [isPublic, setIsPublic] = useState(false);
  const [photoVersion, setPhotoVersion] = useState(0);
  const [loadError, setLoadError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const load = useCallback(async () => {
    if (!staffId) return;
    try {
      const p = await staffProfileApi.get(staffId);
      setProfile(p);
      setHeadline(p.headline ?? '');
      setBio(p.public_bio ?? '');
      setIsPublic(p.is_public);
      setLoadError(false);
    } catch {
      setLoadError(true);
    }
  }, [staffId]);

  useEffect(() => {
    load();
  }, [load]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffId) return;
    setSaving(true);
    setNotice(null);
    try {
      await staffProfileApi.update(staffId, { headline: headline.trim() || null, public_bio: bio.trim() || null, is_public: isPublic });
      setNotice({ type: 'success', text: 'انحفظ ملفك العام.' });
      await load();
    } catch {
      setNotice({ type: 'error', text: 'ما قدرنا ناحفظ الملف. جرّب مرة ثانية.' });
    } finally {
      setSaving(false);
    }
  };

  if (!staffId) {
    return <ErrorState title="ما فيه ملف معلم" description="هذا الحساب مو مربوط بملف معلم." />;
  }
  if (loadError) {
    return <ErrorState title="ما قدرنا نحمّل الملف" description="تأكد من الاتصال وجرّب مرة ثانية." onRetry={load} />;
  }

  return (
    <div className="space-y-6">
      <PageHeader title="ملفي العام" subtitle="صورتك ونبذتك زي ما يشوفها الزوار في صفحة المعلمين. بيانات تواصلك ما تطلع أبداً." />

      <Card className="max-w-2xl space-y-6 p-6">
        <ImageUploader
          shape="avatar"
          label="صورتي الشخصية"
          hasImage={Boolean(profile?.has_photo)}
          version={photoVersion}
          loadCurrent={() => staffProfileApi.photoBlob(staffId)}
          onUpload={async (file) => {
            await staffProfileApi.uploadPhoto(staffId, file);
            setPhotoVersion((v) => v + 1);
            await load();
          }}
          onRemove={async () => {
            await staffProfileApi.deletePhoto(staffId);
            await load();
          }}
        />

        <form onSubmit={save} className="space-y-4 border-t border-border pt-6">
          <div>
            <label htmlFor="headline" className="mb-1 block text-sm font-medium text-fg">
              العنوان المختصر
            </label>
            <Input id="headline" value={headline} maxLength={160} onChange={(e) => setHeadline(e.target.value)} placeholder="مثلاً: معلم فيزياء — خبرة ١٠ سنين" />
          </div>
          <div>
            <label htmlFor="bio" className="mb-1 block text-sm font-medium text-fg">
              نبذة تعريفية
            </label>
            <Textarea id="bio" rows={5} maxLength={2000} value={bio} onChange={(e) => setBio(e.target.value)} />
          </div>
          <div className="space-y-3">
            <Switch
              checked={isPublic}
              onChange={async (checked) => {
                if (!staffId) return;
                setIsPublic(checked);
                setNotice(null);
                try {
                  await staffProfileApi.update(staffId, { is_public: checked });
                  setNotice({
                    type: 'success',
                    text: checked ? 'ملفك صار ظاهر للناس في صفحة المعلمين وفي دليل المنصة.' : 'خبّينا ملفك عن الناس.'
                  });
                  await load();
                } catch {
                  setIsPublic(!checked);
                  setNotice({ type: 'error', text: 'ما قدرنا نغيّر ظهور ملفك. جرّب مرة ثانية.' });
                }
              }}
              label="طلّع ملفي في صفحة المعلمين ودليل المنصة"
              description="إذا فعّلته، اسمك وصورتك ونبذتك بتطلع في صفحة المعلمين وفي قسم المعلمين بالصفحة الرئيسية."
            />

            <div className="flex flex-wrap items-center gap-3 pr-8">
              <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                isPublic ? 'bg-success/15 text-success border border-success/30' : 'bg-muted text-secondary border border-border'
              }`}>
                {isPublic ? '● ملفك ظاهر للناس' : '○ ملفك مخفي عن الناس'}
              </span>
              {tenant?.slug && isPublic && (
                <Link
                  href={`/a/${tenant.slug}/teachers`}
                  target="_blank"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
                >
                  شوف صفحتك العامة <ExternalLink size={12} aria-hidden />
                </Link>
              )}
            </div>
          </div>

          {notice && (
            <p role="status" className={notice.type === 'success' ? 'text-sm font-medium text-success' : 'text-sm font-medium text-danger'}>
              {notice.text}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" variant="primary" isLoading={saving} disabled={saving}>
              احفظ الملف
            </Button>
            {tenant?.slug && (
              <Link href={`/a/${tenant.slug}/teachers`} target="_blank" className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline">
                شوف صفحتك العامة <ExternalLink size={14} aria-hidden />
              </Link>
            )}
          </div>
        </form>
      </Card>
    </div>
  );
}
