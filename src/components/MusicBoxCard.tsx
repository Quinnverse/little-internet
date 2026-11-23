import React, { useEffect, useRef, useState } from 'react';
import { Music, Pause, Play } from 'lucide-react';
import type { WebsiteConfig } from '../types.ts';

interface MusicBoxCardProps {
  track: WebsiteConfig['musicTrack'];
  canEdit: boolean;
  onChangeTrack: (track: WebsiteConfig['musicTrack']) => void;
  skinClass?: string;
}

const TRACKS: { id: WebsiteConfig['musicTrack']; label: string; freqs: number[] }[] = [
  { id: 'rainy-lofi', label: 'Rainy Desk Chords', freqs: [261.63, 329.63, 392.0, 493.88] }, // Cmaj7
  { id: 'music-box', label: 'Nostalgic Music Box', freqs: [392.0, 493.88, 587.33, 659.25] }, // G6
  { id: 'late-night-jazz', label: 'Midnight Radio Rhodes', freqs: [220.0, 261.63, 329.63, 392.0] }, // Am7
];

export const MusicBoxCard: React.FC<MusicBoxCardProps> = ({
  track,
  canEdit,
  onChangeTrack,
  skinClass = 'bg-[#FFFDF9] border-[#E5E0D8] text-[#1C1917]',
}) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const timerRef = useRef<number | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);

  const activeTrack = TRACKS.find((t) => t.id === track) ?? TRACKS[0];

  const stopAudio = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (ctxRef.current) {
      ctxRef.current.close().catch(() => {});
      ctxRef.current = null;
    }
    setIsPlaying(false);
  };

  useEffect(() => {
    return () => stopAudio();
  }, []);

  const togglePlay = () => {
    if (isPlaying) {
      stopAudio();
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    ctxRef.current = ctx;
    let step = 0;

    const playNote = () => {
      if (!ctxRef.current) return;
      const now = ctxRef.current.currentTime;
      const freq = activeTrack.freqs[step % activeTrack.freqs.length];
      step += 1;

      const osc = ctxRef.current.createOscillator();
      const gain = ctxRef.current.createGain();
      osc.type = track === 'music-box' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.05, now + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);

      osc.connect(gain);
      gain.connect(ctxRef.current.destination);
      osc.start(now);
      osc.stop(now + 0.95);
    };

    playNote();
    timerRef.current = window.setInterval(playNote, 750);
    setIsPlaying(true);
  };

  return (
    <div className={`rounded-xl border p-4 shadow-xs ${skinClass}`}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#2F6B4F]/10 text-[#2F6B4F] flex items-center justify-center shrink-0">
            <Music className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-mono-tabular opacity-70">Background Music Box</div>
            <div className="text-xs font-semibold truncate">{activeTrack.label}</div>
          </div>
        </div>

        <button
          type="button"
          onClick={togglePlay}
          aria-label={isPlaying ? 'Pause background music' : 'Play background music'}
          className="w-9 h-9 rounded-lg bg-[#2F6B4F] hover:bg-[#265840] text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors"
        >
          {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
        </button>
      </div>

      {canEdit && (
        <div className="mt-3 pt-2.5 border-t border-black/10">
          <select
            value={track}
            onChange={(e) => {
              stopAudio();
              onChangeTrack(e.target.value as WebsiteConfig['musicTrack']);
            }}
            aria-label="Choose room background track"
            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-black/15 bg-white/80 text-[#1C1917]"
          >
            {TRACKS.map((t) => (
              <option key={t.id} value={t.id}>
                BGM: {t.label}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
};
