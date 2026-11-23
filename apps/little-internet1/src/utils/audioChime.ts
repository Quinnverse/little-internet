// Synthesizes a warm porch doorbell / answering machine chime via Web Audio API,
// and optionally speaks the host's welcome greeting if no mic recording exists yet.

export function playAnsweringMachineChime(onEnded?: () => void): () => void {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    const timer = window.setTimeout(() => onEnded?.(), 2000);
    return () => window.clearTimeout(timer);
  }

  const ctx = new AudioCtx();
  const now = ctx.currentTime;
  const notes = [523.25, 659.25, 783.99, 659.25, 587.33];

  notes.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now + idx * 0.24);

    gain.gain.setValueAtTime(0.001, now + idx * 0.24);
    gain.gain.exponentialRampToValueAtTime(0.075, now + idx * 0.24 + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.24 + 0.34);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + idx * 0.24);
    osc.stop(now + idx * 0.24 + 0.36);
  });

  const beepOsc = ctx.createOscillator();
  const beepGain = ctx.createGain();
  beepOsc.type = 'triangle';
  beepOsc.frequency.setValueAtTime(940, now + 1.35);
  beepGain.gain.setValueAtTime(0.001, now + 1.35);
  beepGain.gain.exponentialRampToValueAtTime(0.08, now + 1.37);
  beepGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.72);
  beepOsc.connect(beepGain);
  beepGain.connect(ctx.destination);
  beepOsc.start(now + 1.35);
  beepOsc.stop(now + 1.75);

  const timeout = window.setTimeout(() => {
    ctx.close().catch(() => {});
    onEnded?.();
  }, 1900);

  return () => {
    window.clearTimeout(timeout);
    ctx.close().catch(() => {});
  };
}

export function playHostWelcomeGreeting(
  audioDataUrl: string | undefined,
  greetingText: string,
  onEnded?: () => void
): () => void {
  let cancelled = false;
  let audioEl: HTMLAudioElement | null = null;
  let stopChime: (() => void) | null = null;

  if (audioDataUrl) {
    audioEl = new Audio(audioDataUrl);
    audioEl.onended = () => {
      if (!cancelled) onEnded?.();
    };
    audioEl.onerror = () => {
      if (!cancelled) {
        stopChime = playAnsweringMachineChime(onEnded);
      }
    };
    audioEl.play().catch(() => {
      if (!cancelled) {
        stopChime = playAnsweringMachineChime(onEnded);
      }
    });
  } else {
    stopChime = playAnsweringMachineChime(() => {
      if (cancelled) return;
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
          const utter = new SpeechSynthesisUtterance(greetingText);
          utter.rate = 0.96;
          utter.pitch = 1.02;
          utter.onend = () => {
            if (!cancelled) onEnded?.();
          };
          utter.onerror = () => {
            if (!cancelled) onEnded?.();
          };
          window.speechSynthesis.speak(utter);
          return;
        } catch {
          // Fall back to chime completion
        }
      }
      onEnded?.();
    });
  }

  return () => {
    cancelled = true;
    stopChime?.();
    if (audioEl) {
      audioEl.pause();
      audioEl.currentTime = 0;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
  };
}
