'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { Button } from '../../components/ui/button';
import type { VideoPlaybackEvent } from '../../lib/education-api';
import { clockLabel, dueQuestion, trackableUrl } from './lesson-rules';
import type { StudentLessonQuestion } from './lesson-questions-api';
import { QuestionCard } from './question-card';
import { useEmbedPlayer, type EmbedEvent } from './use-embed-player';

interface LessonVideoProps {
  title: string;
  directUrl?: string | null;
  embedUrl?: string | null;
  isProtected: boolean;
  blurred: boolean;
  resumeAt: number;
  questions: StudentLessonQuestion[];
  onAnswered: (question: StudentLessonQuestion) => void;
  onPlayback: (type: VideoPlaybackEvent['type'], position: number) => void;
  /** False when the player never tells its time, so the page offers «خلّصته» by hand. */
  onTrackable: (trackable: boolean) => void;
}

/**
 * The lesson's video with the teacher's questions on top at their moments (ORG-5). A file, YouTube and Vimeo are exact and
 * are paused by the page. Google Drive tells nothing, so there a clock of watching time stands in and the student pauses.
 */
export function LessonVideo({ title, directUrl, embedUrl, isProtected, blurred, resumeAt, questions, onAnswered, onPlayback, onTrackable }: LessonVideoProps) {
  const video = useRef<HTMLVideoElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [filePosition, setFilePosition] = useState(0);
  const [clock, setClock] = useState({ running: false, seconds: 0 });
  const [ended, setEnded] = useState(false);
  const [skipped, setSkipped] = useState<ReadonlySet<string>>(() => new Set());
  const [open, setOpen] = useState<string | null>(null);

  const src = useMemo(() => (embedUrl && typeof window !== 'undefined' ? trackableUrl(embedUrl, window.location.origin) : (embedUrl ?? null)), [embedUrl]);
  const onEmbed = useCallback(
    (event: EmbedEvent, position: number) => {
      setEnded(event === 'ended');
      onPlayback(event === 'play' ? 'start' : event === 'pause' ? 'pause' : 'end', position);
    },
    [onPlayback],
  );
  const embed = useEmbedPlayer(frame, directUrl ? null : src, onEmbed);
  const byClock = !directUrl && Boolean(src) && embed.tracking === 'none';
  const position = directUrl ? filePosition : byClock ? clock.seconds : embed.position;

  useEffect(() => onTrackable(Boolean(directUrl) || embed.tracking !== 'none'), [directUrl, embed.tracking, onTrackable]);

  // A sign of life every 15 seconds while the video plays.
  const { positionRef, playing } = embed;
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (video.current && !video.current.paused) onPlayback('heartbeat', Math.floor(video.current.currentTime));
      else if (playing.current === 'play') onPlayback('heartbeat', Math.floor(positionRef.current));
    }, 15000);
    return () => window.clearInterval(timer);
  }, [onPlayback, playing, positionRef]);

  const waiting = questions.some((q) => !q.answer);
  const due = dueQuestion(questions, position, skipped, ended);
  const current = questions.find((q) => q.id === open) ?? due;

  useEffect(() => {
    if (!byClock || !clock.running || current) return;
    const timer = window.setInterval(() => setClock((c) => ({ ...c, seconds: c.seconds + 1 })), 1000);
    return () => window.clearInterval(timer);
  }, [byClock, clock.running, current]);

  // Its moment came: pause, and leave full screen or the question would be behind the video.
  const { pause, play } = embed;
  const dueId = due?.id;
  useEffect(() => {
    if (!dueId) return;
    setOpen(dueId);
    video.current?.pause();
    pause();
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  }, [dueId, pause]);

  const resume = () => {
    setOpen(null);
    if (ended || dueQuestion(questions, position, skipped, ended)) return;
    if (video.current) void video.current.play().catch(() => {});
    else play();
  };
  const later = (id: string) => {
    const next = new Set(skipped).add(id);
    setSkipped(next);
    setOpen(null);
    if (ended || dueQuestion(questions, position, next, ended)) return;
    if (video.current) void video.current.play().catch(() => {});
    else play();
  };

  const look = `h-full w-full transition-all duration-150 ${isProtected && blurred ? 'blur-2xl opacity-15' : ''}`;

  return (
    <>
      {directUrl ? (
        <video
          ref={video}
          src={directUrl}
          controls
          controlsList={isProtected ? 'nodownload noplaybackrate' : undefined}
          disablePictureInPicture={isProtected}
          onContextMenu={isProtected ? (e) => e.preventDefault() : undefined}
          className={`${look} object-contain`}
          onLoadedMetadata={(e) => {
            if (resumeAt > 5) e.currentTarget.currentTime = resumeAt;
          }}
          onTimeUpdate={(e) => setFilePosition(Math.floor(e.currentTarget.currentTime))}
          onPlay={(e) => {
            // A required question is still open: the video waits for it.
            if (current) {
              e.currentTarget.pause();
              return;
            }
            setEnded(false);
            onPlayback('start', Math.floor(e.currentTarget.currentTime));
          }}
          onPause={(e) => onPlayback('pause', Math.floor(e.currentTarget.currentTime))}
          onSeeked={(e) => onPlayback('seek', Math.floor(e.currentTarget.currentTime))}
          onEnded={(e) => {
            setEnded(true);
            onPlayback('end', Math.floor(e.currentTarget.currentTime));
          }}
        />
      ) : (
        src && (
          <iframe
            ref={frame}
            src={src}
            title={title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
            allowFullScreen
            className={`${look} border-0`}
          />
        )
      )}

      {byClock && waiting && !clock.running && !current && (
        <div className="absolute inset-0 z-20 grid place-items-center bg-black/80 p-6 text-center">
          <div className="max-w-md space-y-4">
            <p className="text-sm font-bold text-white">
              {clock.seconds > 0 ? 'وقّفنا العدّ. إذا رجعت تشغّل الفيديو اضغط كمّل.' : 'في هذا الدرس أسئلة تطلع لك وأنت تتفرج. اضغط ابدأ وشغّل الفيديو على طول.'}
            </p>
            <Button variant="primary" size="sm" onClick={() => setClock((c) => ({ ...c, running: true }))}>
              <Play size={16} aria-hidden /> {clock.seconds > 0 ? 'كمّل' : 'ابدأ'}
            </Button>
          </div>
        </div>
      )}
      {byClock && waiting && clock.running && !current && (
        <button
          type="button"
          onClick={() => setClock((c) => ({ ...c, running: false }))}
          className="absolute start-3 top-3 z-20 inline-flex min-h-11 items-center gap-1.5 rounded-md bg-black/70 px-3 text-xs font-semibold text-white hover:bg-black/85"
        >
          <Pause size={14} aria-hidden /> وقّفت الفيديو؟ <span dir="ltr">{clockLabel(clock.seconds)}</span>
        </button>
      )}

      {current && (
        <div role="dialog" aria-label="سؤال من الدرس" className="fixed inset-0 z-[60] grid overflow-y-auto bg-black/85 p-3 sm:absolute sm:z-40 sm:p-6">
          <div className="m-auto w-full max-w-xl rounded-lg border border-border bg-surface-sunken p-4 sm:p-5">
            <QuestionCard
              key={current.id}
              question={current}
              onAnswered={onAnswered}
              onContinue={resume}
              onLater={() => later(current.id)}
              hint={byClock ? 'وقّف الفيديو وجاوب، وبعدها كمّل.' : undefined}
            />
          </div>
        </div>
      )}
    </>
  );
}
