'use client';

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { embedKind } from './lesson-rules';

export type EmbedEvent = 'play' | 'pause' | 'ended';

/** `waiting`: the player has not answered yet. `none`: it never tells its time (Google Drive, or it stayed silent). */
export type EmbedTracking = 'waiting' | 'exact' | 'none';

const SILENCE_MS = 8000;

/**
 * Hears and pauses the YouTube or Vimeo player inside a frame through the messages both publish for it, so no script of
 * theirs runs in our page. Messages are taken only from this frame's window and from the player's own address.
 */
export function useEmbedPlayer(frame: RefObject<HTMLIFrameElement | null>, url: string | null, onEvent: (event: EmbedEvent, position: number) => void) {
  const kind = embedKind(url);
  const [tracking, setTracking] = useState<EmbedTracking>('waiting');
  const [position, setPosition] = useState(0);
  const positionRef = useRef(0);
  const stateRef = useRef<EmbedEvent | null>(null);
  const listener = useRef(onEvent);
  useEffect(() => {
    listener.current = onEvent;
  }, [onEvent]);

  const post = useCallback(
    (message: Record<string, unknown>) => {
      if (!url || kind === 'other') return;
      frame.current?.contentWindow?.postMessage(JSON.stringify(message), new URL(url).origin);
    },
    [frame, kind, url],
  );

  useEffect(() => {
    positionRef.current = 0;
    stateRef.current = null;
    setPosition(0);
    if (!url || kind === 'other') {
      setTracking('none');
      return;
    }
    setTracking('waiting');
    const origin = new URL(url).origin;
    let heard = false;

    const hear = () => {
      if (heard) return;
      heard = true;
      setTracking('exact');
    };
    const at = (seconds: unknown) => {
      if (typeof seconds !== 'number' || !Number.isFinite(seconds)) return;
      hear();
      positionRef.current = seconds;
      setPosition(Math.floor(seconds));
    };
    const change = (event: EmbedEvent) => {
      if (stateRef.current === event) return;
      stateRef.current = event;
      listener.current(event, Math.floor(positionRef.current));
    };

    const onMessage = (e: MessageEvent) => {
      if (e.origin !== origin || e.source !== frame.current?.contentWindow) return;
      let data: { event?: string; info?: { currentTime?: number; playerState?: number } | number; data?: { seconds?: number } };
      try {
        data = typeof e.data === 'string' ? JSON.parse(e.data) : e.data;
      } catch {
        return;
      }
      if (!data || typeof data !== 'object') return;

      if (kind === 'youtube') {
        const info = typeof data.info === 'object' && data.info ? data.info : null;
        at(info?.currentTime);
        const state = info?.playerState ?? (data.event === 'onStateChange' && typeof data.info === 'number' ? data.info : undefined);
        if (state === 1) change('play');
        if (state === 2) change('pause');
        if (state === 0) change('ended');
        return;
      }
      if (data.event === 'ready') {
        for (const name of ['timeupdate', 'play', 'pause', 'ended']) post({ method: 'addEventListener', value: name });
        hear();
      }
      at(data.data?.seconds);
      if (data.event === 'play' || data.event === 'pause' || data.event === 'ended') change(data.event);
    };

    // YouTube starts talking after a `listening` message; it is repeated because the frame may still be loading.
    const hello = () => (kind === 'youtube' ? post({ event: 'listening', id: 'lesson', channel: 'widget' }) : post({ method: 'ping' }));
    const knock = window.setInterval(() => (heard ? window.clearInterval(knock) : hello()), 500);
    const giveUp = window.setTimeout(() => {
      if (!heard) setTracking('none');
    }, SILENCE_MS);
    window.addEventListener('message', onMessage);
    return () => {
      window.clearInterval(knock);
      window.clearTimeout(giveUp);
      window.removeEventListener('message', onMessage);
    };
  }, [frame, kind, post, url]);

  const pause = useCallback(() => post(kind === 'youtube' ? { event: 'command', func: 'pauseVideo', args: [] } : { method: 'pause' }), [kind, post]);
  const play = useCallback(() => post(kind === 'youtube' ? { event: 'command', func: 'playVideo', args: [] } : { method: 'play' }), [kind, post]);

  return { kind, tracking, position, positionRef, playing: stateRef, pause, play };
}
