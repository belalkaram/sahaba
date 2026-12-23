'use client';

import React, { useEffect, useState, useRef, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { educationApi, VideoPlaybackEvent } from '../../../../../../lib/education-api';
import { integrationApi } from '../../../../../../lib/integration-api';
import type { Course, Lesson, MediaAsset, LessonProgressData } from '../../../../../../types';
import { useAuth } from '../../../../../../context/auth-context';
import {
  BookOpenIcon,
  CheckCircleIcon,
  ClockIcon,
  LockIcon,
  PlayIcon,
  VideoIcon,
  FileTextIcon,
  DownloadIcon,
  IconBack,
} from '../../../../../../components/icons'

import { formatNumber, formatPercent } from '../../../../../../lib/format';
import { BookmarkIcon, BookmarkCheckIcon } from '../../../../../../components/icons';
import { useSavedVideos } from '../../../../../../features/student-dashboard';
import { useToast } from '../../../../../../components/ui/toast';
import { ProtectedFileLink } from '../../../../../../components/ui/protected-file-link';
import { apiMessage } from '../../../../../../lib/api-message';

export default function StudentLessonPlayerPage() {
  const toast = useToast();
  const params = useParams();
  const router = useRouter();
  const courseId = params?.id as string;
  const lessonId = params?.lessonId as string;

  const { user } = useAuth();
  const { isSaved, toggleVideo } = useSavedVideos(user?.id);

  // State
  const [course, setCourse] = useState<Course | null>(null);
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [mediaAsset, setMediaAsset] = useState<MediaAsset | null>(null);
  const [embedUrl, setEmbedUrl] = useState<string | null>(null);
  const [progress, setProgress] = useState<LessonProgressData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isCompleted, setIsCompleted] = useState(false);
  const [completing, setCompleting] = useState(false);

  // Layout state
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [activeTab, setActiveTab] = useState<'video' | 'materials'>('video');

  // Anti-abuse watermark position & capture deterrence (paid/subscription lessons only)
  const [watermarkPos, setWatermarkPos] = useState({ top: '15%', left: '20%' });
  const [windowHidden, setWindowHidden] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);

  // Video player ref & tracking state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const pendingEventsRef = useRef<VideoPlaybackEvent[]>([]);

  // Paid / subscription content gets watermark + copy/capture deterrents; free content stays shareable.
  const isProtectedVideo = !(lesson?.is_free_preview || course?.is_free);

  // Dynamic watermark movement & capture-deterrence listeners (only for protected content)
  useEffect(() => {
    if (!isProtectedVideo) {
      setWindowHidden(false);
      return;
    }

    const interval = setInterval(() => {
      const top = Math.floor(Math.random() * 72 + 10) + '%';
      const left = Math.floor(Math.random() * 68 + 10) + '%';
      setWatermarkPos({ top, left });
    }, 6000);

    const onVisibility = () => setWindowHidden(document.hidden);
    const onBlur = () => setWindowHidden(true);
    const onFocus = () => setWindowHidden(false);
    const onKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (
        e.key === 'PrintScreen'
        || e.key === 'F12'
        || ((e.ctrlKey || e.metaKey) && (key === 's' || key === 'u' || key === 'p'))
        || ((e.ctrlKey || e.metaKey) && e.shiftKey && (key === 'i' || key === 'j' || key === 'c'))
      ) {
        e.preventDefault();
        if (e.key === 'PrintScreen') {
          setWindowHidden(true);
          window.setTimeout(() => setWindowHidden(false), 1800);
        }
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);
    window.addEventListener('keydown', onKeyDown);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isProtectedVideo]);

  // Flush video events to backend
  const flushEvents = useCallback(async () => {
    if (!lessonId || pendingEventsRef.current.length === 0) return;
    const batch = [...pendingEventsRef.current];
    pendingEventsRef.current = [];

    try {
      const result = await educationApi.sendLessonEvents(lessonId, batch);
      if (result?.progress) {
        setProgress(result.progress);
        if (result.progress.completed_at) {
          setIsCompleted(true);
        }
      }
    } catch {
      // Non-blocking sync error
    }
  }, [lessonId]);

  // Periodic flush every 15 seconds
  useEffect(() => {
    const timer = setInterval(() => {
      if (videoRef.current && !videoRef.current.paused) {
        const currentPos = Math.floor(videoRef.current.currentTime);
        pendingEventsRef.current.push({
          type: 'heartbeat',
          position_seconds: currentPos,
          client_ts: Date.now(),
        });
      }
      flushEvents();
    }, 15000);

    return () => {
      clearInterval(timer);
      flushEvents();
    };
  }, [flushEvents]);

  // Load Course Outline & Current Lesson
  useEffect(() => {
    if (!courseId || !lessonId) return;

    let mounted = true;

    const loadData = async () => {
      try {
        setLoading(true);
        setError(null);

        // Fetch course outline
        const outline = await educationApi.getCourseOutline(courseId);
        if (!mounted) return;
        setCourse(outline);

        // Find current lesson in outline
        let foundLesson: Lesson | null = null;
        if (outline.modules) {
          for (const m of outline.modules) {
            const found = m.lessons?.find((l) => l.id === lessonId);
            if (found) {
              foundLesson = found;
              break;
            }
          }
        }

        if (!foundLesson) {
          // Fallback direct lesson fetch
          foundLesson = await educationApi.getLesson(courseId, lessonId);
        }

        if (!mounted) return;
        setLesson(foundLesson);

        // Check if access allowed
        const isAllowed = foundLesson.access?.allowed ?? (foundLesson.is_free_preview || outline.is_free);
        if (!isAllowed) {
          setError('هذا الدرس يبي له باقة اشتراك سارية. اشترك عشان تقدر تدخله.');
          setLoading(false);
          return;
        }

        // Set progress
        if (foundLesson.progress) {
          setProgress(foundLesson.progress);
          setIsCompleted(Boolean(foundLesson.progress.completed_at));
        }

        // Check for media asset
        // The API sends the relation as `media_assets`. The outline may leave it out, so read the lesson
        // itself (GET /media is staff-only and answers 403 to a student).
        const firstMedia = (l: Lesson) => l.media_assets?.[0] ?? l.mediaAssets?.[0] ?? null;
        let media = firstMedia(foundLesson);
        if (!media) {
          const full = await educationApi.getLesson(courseId, lessonId);
          media = firstMedia(full);
        }
        setMediaAsset(media);

        // Fetch secure embed if media exists
        if (media?.id) {
          try {
            const embed = await integrationApi.getMediaEmbed(media.id);
            if (mounted) setEmbedUrl(embed);
          } catch {
            // Embed fetch fallback
          }
        }
      } catch (err: unknown) {
        if (!mounted) return;
        const e = err as { response?: { data?: { message?: string; error_code?: string } } };
        setError(apiMessage(e, 'ما قدرنا نحمّل الدرس.'));
      } finally {
        if (mounted) setLoading(false);
      }
    };

    loadData();

    return () => {
      mounted = false;
    };
  }, [courseId, lessonId]);

  // Restore playback position once video is loaded
  const handleLoadedMetadata = () => {
    if (videoRef.current && progress?.last_position_seconds) {
      if (progress.last_position_seconds > 5 && !isCompleted) {
        videoRef.current.currentTime = progress.last_position_seconds;
      }
    }
  };

  // Video event handlers
  const handlePlay = () => {
    if (!videoRef.current) return;
    const pos = Math.floor(videoRef.current.currentTime);
    pendingEventsRef.current.push({
      type: 'start',
      position_seconds: pos,
      client_ts: Date.now(),
    });
  };

  const handlePause = () => {
    if (!videoRef.current) return;
    const pos = Math.floor(videoRef.current.currentTime);
    pendingEventsRef.current.push({
      type: 'pause',
      position_seconds: pos,
      client_ts: Date.now(),
    });
    flushEvents();
  };

  const handleSeeked = () => {
    if (!videoRef.current) return;
    const pos = Math.floor(videoRef.current.currentTime);
    pendingEventsRef.current.push({
      type: 'seek',
      position_seconds: pos,
      client_ts: Date.now(),
    });
  };

  const handleEnded = async () => {
    if (!videoRef.current) return;
    const pos = Math.floor(videoRef.current.currentTime);
    pendingEventsRef.current.push({
      type: 'end',
      position_seconds: pos,
      client_ts: Date.now(),
    });
    await flushEvents();
    setIsCompleted(true);
  };

  // Manual completion for document / text lessons
  const handleCompleteManual = async () => {
    if (!lessonId) return;
    try {
      setCompleting(true);
      const res = await educationApi.completeLesson(lessonId);
      setProgress(res.progress);
      setIsCompleted(true);
      toast.success('تم تسجيل إكمال الدرس');
    } catch (err: unknown) {
      toast.fromError(err, 'ما قدرنا نسجّل إنك خلّصت الدرس');
    } finally {
      setCompleting(false);
    }
  };

  // Flattened lessons list for prev/next navigation
  const flatLessons = useMemo(() => {
    if (!course?.modules) return [];
    const list: Lesson[] = [];
    course.modules.forEach((mod) => {
      if (mod.lessons) {
        list.push(...mod.lessons);
      }
    });
    return list;
  }, [course]);

  const currentIndex = flatLessons.findIndex((l) => l.id === lessonId);
  const prevLesson = currentIndex > 0 ? flatLessons[currentIndex - 1] : null;
  const nextLesson = currentIndex >= 0 && currentIndex < flatLessons.length - 1 ? flatLessons[currentIndex + 1] : null;

  const watermarkText = useMemo(() => {
    const studentCode = user?.student?.student_code;
    const name = user?.name || 'طالب';
    const contact = user?.phone || user?.email || '';
    return `${name} • ${studentCode ? `[${studentCode}]` : ''} • ${contact}`;
  }, [user]);

  if (loading) {
    return (
      <div className="py-28 text-center text-fg-muted text-sm">
        <div className="inline-block animate-spin w-8 h-8 border-2 border-primary border-t-transparent rounded-full mb-3" />
        <p>نجهّز لك الدرس...</p>
      </div>
    );
  }

  if (error || !lesson) {
    return (
      <div className="p-8 rounded-lg bg-surface border border-border text-center max-w-lg mx-auto mt-12 space-y-4">
        <div className="w-12 h-12 rounded-full bg-warning-subtle text-warning flex items-center justify-center mx-auto font-bold text-lg">
          <LockIcon size={20} />
        </div>
        <h3 className="text-base font-bold text-fg">المحتوى مو متاح</h3>
        <p className="text-xs text-fg-muted leading-relaxed">
          {error || 'المعذرة، ما عندك صلاحية تدخل هذا الدرس.'}
        </p>
        <div className="flex items-center justify-center gap-3 pt-2">
          <Link
            href={`/student/courses/${courseId}`}
            className="px-4 py-2 rounded-md border border-border text-xs text-fg-muted hover:text-fg hover:bg-surface-raised transition-colors"
          >
            نظرة على المقرر
          </Link>
          <Link
            href="/student/plans"
            className="px-5 py-2 rounded-md bg-primary text-primary-fg font-semibold text-xs hover:bg-primary-hover transition-colors shadow-xs"
          >
            شوف الباقات
          </Link>
        </div>
      </div>
    );
  }

  // Determine video source
  const directVideoUrl = lesson.video_url;
  const effectiveEmbed = embedUrl || mediaAsset?.embed_url;

  return (
    <div className="space-y-4 text-start">
      {/* Top Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-surface border border-border px-5 py-3.5 rounded-lg shadow-xs">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href={`/student/courses/${courseId}`}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-fg-muted hover:text-primary transition-colors shrink-0"
          >
            <IconBack size={14} />
            {course?.title || 'المقرر'}
          </Link>
          <span className="text-border">/</span>
          <h1 className="text-sm font-bold text-fg truncate">{lesson.title}</h1>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              toggleVideo({
                id: lesson.id,
                lessonId: lesson.id,
                lessonTitle: lesson.title,
                courseId: courseId,
                courseTitle: course?.title || 'مقرر دراسي',
                courseCode: course?.code,
                durationMinutes: lesson.duration_minutes || (lesson.duration_seconds ? Math.round(lesson.duration_seconds / 60) : 45),
                savedAt: new Date().toISOString(),
              })
            }
            title={isSaved(lesson.id) ? 'شيله من المحفوظات' : 'احفظه وشوفه بعدين'}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-semibold transition-colors ${
              isSaved(lesson.id)
                ? 'bg-warning-subtle text-warning border-warning/30'
                : 'border-border bg-surface text-fg-muted hover:text-fg hover:bg-surface-raised'
            }`}
          >
            {isSaved(lesson.id) ? (
              <>
                <BookmarkCheckIcon size={14} />
                <span>محفوظ</span>
              </>
            ) : (
              <>
                <BookmarkIcon size={14} />
                <span>احفظ الفيديو</span>
              </>
            )}
          </button>
          {isCompleted ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-success bg-success-subtle px-3 py-1.5 rounded-full border border-success/20">
              <CheckCircleIcon size={14} />
              خلّصت الدرس
            </span>
          ) : (
            <span className="text-xs font-medium text-fg-muted bg-surface-raised px-3 py-1.5 rounded-full border border-border">
              شغّال عليها ({formatPercent(progress?.percent || 0)})
            </span>
          )}

          <button
            onClick={() => setSidebarOpen((v) => !v)}
            className="px-3 py-1.5 rounded-md border border-border text-xs font-medium text-fg-muted hover:text-fg hover:bg-surface-raised transition-colors"
          >
            {sidebarOpen ? 'خبّ المنهج' : 'طلّع المنهج'}
          </button>
        </div>
      </div>

      {/* Main Grid: Player on right, Outline on left in RTL */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        {/* Content Area */}
        <div className={`${sidebarOpen ? 'lg:col-span-3' : 'lg:col-span-4'} space-y-4 transition-all`}>
          {/* Player / Content Container */}
          <div className="rounded-lg bg-surface border border-border overflow-hidden shadow-xs relative">
            {lesson.type === 'video' ? (
              <div
                onContextMenu={isProtectedVideo ? (e) => e.preventDefault() : undefined}
                className={`relative aspect-video w-full bg-black flex items-center justify-center overflow-hidden group ${
                  isProtectedVideo ? 'select-none print:hidden' : ''
                }`}
              >
                {directVideoUrl ? (
                  <video
                    ref={videoRef}
                    src={directVideoUrl}
                    controls
                    controlsList={isProtectedVideo ? 'nodownload noplaybackrate' : undefined}
                    disablePictureInPicture={isProtectedVideo}
                    onContextMenu={isProtectedVideo ? (e) => e.preventDefault() : undefined}
                    className={`w-full h-full object-contain transition-all duration-150 ${
                      isProtectedVideo && windowHidden ? 'blur-2xl opacity-15' : ''
                    }`}
                    onLoadedMetadata={handleLoadedMetadata}
                    onPlay={handlePlay}
                    onPause={handlePause}
                    onSeeked={handleSeeked}
                    onEnded={handleEnded}
                  />
                ) : effectiveEmbed ? (
                  <iframe
                    src={effectiveEmbed}
                    title={lesson.title}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    className={`w-full h-full border-0 transition-all duration-150 ${
                      isProtectedVideo && windowHidden ? 'blur-2xl opacity-15' : ''
                    }`}
                  />
                ) : (
                  <div className="text-center p-8 text-fg-muted text-xs space-y-2">
                    <VideoIcon size={36} className="mx-auto text-fg-muted/40" />
                    <p>للحين ما انرفع فيديو لهذا الدرس.</p>
                  </div>
                )}

                {isProtectedVideo && windowHidden && (
                  <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/85 text-center p-6">
                    <p className="text-sm font-bold text-white">
                      تم إخفاء الفيديو مؤقتاً لحماية المحتوى — ارجع للنافذة عشان تكمل المشاهدة.
                    </p>
                  </div>
                )}

                {/* Anti-Abuse Floating Dynamic Watermark (subscription/paid lessons only) */}
                {isProtectedVideo && (
                  <div
                    className="absolute pointer-events-none text-xs font-mono font-bold text-white/45 bg-black/45 px-3 py-1 rounded-xs backdrop-blur-[2px] transition-all duration-1000 z-20"
                    style={{ top: watermarkPos.top, left: watermarkPos.left }}
                  >
                    {watermarkText}
                  </div>
                )}

                {/* Share action for free/outside-subscription videos */}
                {!isProtectedVideo && (directVideoUrl || effectiveEmbed) && (
                  <button
                    type="button"
                    onClick={() => {
                      const url = window.location.href;
                      if (navigator.share) {
                        void navigator.share({ title: lesson.title, url }).catch(() => {});
                      } else if (navigator.clipboard) {
                        void navigator.clipboard.writeText(url);
                        setShareCopied(true);
                        window.setTimeout(() => setShareCopied(false), 2000);
                      }
                    }}
                    className="absolute top-3 left-3 z-20 rounded-md bg-black/65 px-3 py-1.5 text-xs font-semibold text-white hover:bg-black/85 transition-colors"
                  >
                    {shareCopied ? 'تم نسخ الرابط' : 'مشاركة الفيديو'}
                  </button>
                )}
              </div>
            ) : (
              /* Document / Text Lesson View */
              <div className="p-6 sm:p-8 space-y-6">
                <div className="flex items-center justify-between border-b border-border pb-4">
                  <div>
                    <span className="text-xs font-semibold text-primary uppercase tracking-wider block">
                      {lesson.type === 'document' ? 'ملف تعليمي ومستند' : 'محتوى نصي ومطالعة'}
                    </span>
                    <h2 className="text-xl font-bold text-fg mt-1">{lesson.title}</h2>
                  </div>
                  {!isCompleted && (
                    <button
                      onClick={handleCompleteManual}
                      disabled={completing}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-primary text-primary-fg font-semibold text-xs hover:bg-primary-hover shadow-xs disabled:opacity-50 transition-colors"
                    >
                      <CheckCircleIcon size={14} />
                      {completing ? 'نحفظ...' : 'خلّصته'}
                    </button>
                  )}
                </div>

                {lesson.content ? (
                  // OD-48: reading pane stays light "paper" even in dark mode; OD-47: reading text at text-base.
                  <div data-tone="light" className="prose max-w-[70ch] rounded-lg border border-border bg-surface p-4 text-base leading-loose text-fg whitespace-pre-wrap font-sans sm:p-6">
                    {lesson.content}
                  </div>
                ) : (
                  <p className="text-xs text-fg-muted">ما فيه محتوى مكتوب لهذا الدرس.</p>
                )}
              </div>
            )}

            {/* Lesson Tabs: Overview & Materials */}
            <div className="p-4 sm:p-5 border-t border-border bg-surface-raised/40">
              <div className="flex items-center gap-2 border-b border-border pb-3 mb-4">
                <button
                  onClick={() => setActiveTab('video')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                    activeTab === 'video'
                      ? 'bg-primary text-primary-fg shadow-xs'
                      : 'text-fg-muted hover:text-fg hover:bg-surface-raised'
                  }`}
                >
                  تفاصيل الدرس
                </button>
                <button
                  onClick={() => setActiveTab('materials')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 ${
                    activeTab === 'materials'
                      ? 'bg-primary text-primary-fg shadow-xs'
                      : 'text-fg-muted hover:text-fg hover:bg-surface-raised'
                  }`}
                >
                  <DownloadIcon size={13} />
                  الملفات والمذكرات ({lesson.materials?.length || 0})
                </button>
              </div>

              {activeTab === 'video' ? (
                <div className="space-y-3">
                  <h3 className="text-sm font-bold text-fg">{lesson.title}</h3>
                  <p className="text-xs text-fg-muted leading-relaxed">
                    {lesson.description || 'كمّل الشرح، واستفد من الملفات المرفقة عشان تطلع بأكبر فايدة.'}
                  </p>
                  {lesson.duration_seconds && (
                    <div className="flex items-center gap-1.5 text-xs text-fg-muted">
                      <ClockIcon size={14} />
                      <span>مدة الدرس: {Math.round(lesson.duration_seconds / 60)} دقيقة</span>
                    </div>
                  )}
                </div>
              ) : (
                /* Materials Download List */
                <div className="space-y-2">
                  {(!lesson.materials || lesson.materials.length === 0) ? (
                    <div className="text-center py-6 text-xs text-fg-muted">
                      ما فيه ملفات مرفقة لهذا الدرس.
                    </div>
                  ) : (
                    lesson.materials.map((mat) => (
                      <div
                        key={mat.id}
                        className="flex items-center justify-between gap-3 p-3 rounded-md bg-surface border border-border"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <FileTextIcon size={16} className="text-primary shrink-0" />
                          <div className="min-w-0">
                            <span className="text-xs font-semibold text-fg block truncate">
                              {mat.title}
                            </span>
                            <span className="text-xs text-fg-muted font-mono">
                              {mat.mime || mat.kind} {mat.size ? `• ${formatNumber(mat.size / 1024 / 1024, 2)} MB` : ''}
                            </span>
                          </div>
                        </div>

                        {mat.url ? (
                          <a
                            href={mat.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-primary-subtle text-primary hover:bg-primary hover:text-primary-fg font-semibold text-xs transition-colors shrink-0"
                          >
                            <DownloadIcon size={13} />
                            تحميل
                          </a>
                        ) : (
                          <ProtectedFileLink
                            url={educationApi.getMaterialDownloadUrl(mat.id)}
                            filename={mat.title}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-primary-subtle text-primary hover:bg-primary hover:text-primary-fg font-semibold text-xs transition-colors shrink-0"
                          >
                            <DownloadIcon size={13} />
                            تحميل
                          </ProtectedFileLink>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Bottom Lesson Navigation (Prev / Next) */}
          <div className="flex items-center justify-between gap-3 p-4 rounded-lg bg-surface border border-border shadow-xs">
            {prevLesson ? (
              <Link
                href={`/student/courses/${courseId}/lessons/${prevLesson.id}`}
                className="inline-flex items-center gap-2 text-xs font-semibold text-fg-muted hover:text-primary transition-colors"
              >
                <IconBack size={14} />
                الدرس السابق: {prevLesson.title}
              </Link>
            ) : (
              <span className="text-xs text-fg-subtle">بداية المقرر</span>
            )}

            {nextLesson ? (
              <Link
                href={`/student/courses/${courseId}/lessons/${nextLesson.id}`}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-primary text-primary-fg font-semibold text-xs hover:bg-primary-hover shadow-xs transition-colors"
              >
                الدرس التالي: {nextLesson.title}
                <PlayIcon size={12} />
              </Link>
            ) : (
              <Link
                href={`/student/courses/${courseId}`}
                className="px-4 py-2 rounded-md bg-success text-success-fg font-semibold text-xs hover:bg-success-hover shadow-xs transition-colors"
              >
                خلّصت المقرر، ارجع
              </Link>
            )}
          </div>
        </div>

        {/* Syllabus Outline Sidebar */}
        {sidebarOpen && (
          <div className="lg:col-span-1 space-y-3">
            <div className="rounded-lg bg-surface border border-border p-4 shadow-xs space-y-3">
              <div className="flex items-center justify-between border-b border-border pb-3">
                <h3 className="text-xs font-bold text-fg flex items-center gap-1.5">
                  <BookOpenIcon size={14} className="text-primary" />
                  منهج المقرر
                </h3>
                <span className="text-xs text-fg-muted font-mono">
                  {currentIndex + 1} / {formatNumber(flatLessons.length)}
                </span>
              </div>

              <div className="space-y-4 max-h-[calc(100vh-280px)] overflow-y-auto ps-1">
                {course?.modules?.map((mod, modIdx) => (
                  <div key={mod.id} className="space-y-1.5">
                    <span className="text-xs font-bold text-fg-muted block px-1">
                      {modIdx + 1}. {mod.title}
                    </span>
                    <div className="space-y-1">
                      {mod.lessons?.map((les) => {
                        const isCurrent = les.id === lessonId;
                        const isLesAllowed = les.access?.allowed ?? (les.is_free_preview || course.is_free);
                        const isLesDone = Boolean(les.progress?.completed_at);

                        return (
                          <div
                            key={les.id}
                            onClick={() => {
                              if (isLesAllowed && !isCurrent) {
                                router.push(`/student/courses/${courseId}/lessons/${les.id}`);
                              }
                            }}
                            className={`p-2.5 rounded-xl flex items-center justify-between gap-2 text-xs transition-all ${
                              isCurrent
                                ? 'bg-primary text-primary-fg font-bold shadow-xs'
                                : isLesAllowed
                                ? 'hover:bg-surface-raised text-fg cursor-pointer'
                                : 'text-fg-muted/60 cursor-not-allowed bg-surface-sunken/40'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              {les.type === 'video' ? (
                                <VideoIcon size={13} className={isCurrent ? 'text-primary-fg' : 'text-primary'} />
                              ) : (
                                <FileTextIcon size={13} className="shrink-0" />
                              )}
                              <span className="truncate">{les.title}</span>
                            </div>

                            <div className="shrink-0 flex items-center gap-1">
                              {isLesDone ? (
                                <CheckCircleIcon
                                  size={13}
                                  className={isCurrent ? 'text-primary-fg' : 'text-success'}
                                />
                              ) : !isLesAllowed ? (
                                <LockIcon size={11} className="text-warning" />
                              ) : null}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
