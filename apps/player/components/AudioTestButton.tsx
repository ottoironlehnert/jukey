'use client';

import { useRef, useState } from 'react';

/**
 * Plays a short 440Hz tone on click — enough for the bartender to confirm
 * audio routing works without waiting for a real bid. Uses the Web Audio
 * API so there's no asset to ship.
 */
export function AudioTestButton() {
  const ctxRef = useRef<AudioContext | null>(null);
  const [status, setStatus] = useState<'idle' | 'playing'>('idle');

  function play() {
    setStatus('playing');
    try {
      if (!ctxRef.current) {
        ctxRef.current = new (window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      }
      const ctx = ctxRef.current;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 440;
      // Soft envelope so it doesn't click.
      const now = ctx.currentTime;
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(0.2, now + 0.05);
      gain.gain.linearRampToValueAtTime(0, now + 0.6);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.65);
      osc.onended = () => setStatus('idle');
    } catch {
      setStatus('idle');
    }
  }

  return (
    <button
      type="button"
      onClick={play}
      disabled={status === 'playing'}
      className="rounded-md border border-border bg-accent/30 px-3 py-1 text-xs text-muted-foreground hover:bg-accent disabled:opacity-50"
      title="Plays a short tone — confirms the TV speakers are routed correctly."
    >
      {status === 'playing' ? '♪ tone playing…' : '🔊 Test audio'}
    </button>
  );
}
