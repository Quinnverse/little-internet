import React, { useEffect, useRef, useState } from 'react';
import { Mic, Play, Square, Volume2, MessageSquarePlus } from 'lucide-react';
import type { AccessMode, AnsweringMachine } from '../types.ts';
import { TRANSLATIONS, type Language } from '../i18n.ts';
import { playHostWelcomeGreeting } from '../utils/audioChime.ts';

interface AnsweringMachineCardProps {
  machine: AnsweringMachine;
  ownerName: string;
  lang?: Language;
  isDarkRoom?: boolean;
  canEdit: boolean;
  accessMode: AccessMode;
  onSaveGreetingAudio: (audioDataUrl: string, durationSec: number, greetingText: string) => void;
  onLeaveTapeMessage: (sender: string, transcript: string, audioDataUrl?: string) => void;
}

export const AnsweringMachineCard: React.FC<AnsweringMachineCardProps> = ({
  machine,
  ownerName,
  lang = 'en',
  isDarkRoom = false,
  canEdit,
  onSaveGreetingAudio,
  onLeaveTapeMessage,
}) => {
  const t = TRANSLATIONS[lang];
  const [isPlaying, setIsPlaying] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordError, setRecordError] = useState<string | null>(null);
  const [showLeaveForm, setShowLeaveForm] = useState(false);
  const [senderName, setSenderName] = useState('');
  const [noteText, setNoteText] = useState('');
  const [greetingDraft, setGreetingDraft] = useState(machine.greetingText);

  const stopPlaybackRef = useRef<(() => void) | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordStartRef = useRef<number>(0);

  useEffect(() => {
    setGreetingDraft(machine.greetingText);
  }, [machine.greetingText]);

  useEffect(() => {
    return () => {
      stopPlaybackRef.current?.();
    };
  }, []);

  const handleTogglePlay = () => {
    if (isPlaying) {
      stopPlaybackRef.current?.();
      setIsPlaying(false);
      return;
    }

    setIsPlaying(true);
    stopPlaybackRef.current = playHostWelcomeGreeting(
      machine.audioDataUrl,
      machine.greetingText,
      () => setIsPlaying(false)
    );
  };

  const handleStartRecording = async () => {
    setRecordError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setRecordError(
        lang === 'zh'
          ? '当前浏览器不支持麦克风录制。'
          : 'Microphone recording is not supported in this browser.'
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recordStartRef.current = Date.now();

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((tr) => tr.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        const elapsed = Math.max(1, Math.round((Date.now() - recordStartRef.current) / 1000));
        const reader = new FileReader();
        reader.onloadend = () => {
          if (typeof reader.result === 'string') {
            onSaveGreetingAudio(reader.result, elapsed, greetingDraft);
          }
        };
        reader.readAsDataURL(blob);
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch {
      setRecordError(
        lang === 'zh'
          ? '麦克风权限未开启或设备不可用。'
          : 'Microphone permission was declined or unavailable.'
      );
    }
  };

  const handleStopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  const handleSubmitTape = (e: React.FormEvent) => {
    e.preventDefault();
    if (!senderName.trim() || !noteText.trim()) return;
    onLeaveTapeMessage(senderName.trim(), noteText.trim());
    setSenderName('');
    setNoteText('');
    setShowLeaveForm(false);
  };

  const surfaceClass = isDarkRoom
    ? 'bg-[#262B36] border-[#3C4457] text-[#F4F1EA]'
    : 'bg-[#FFFDF9] border-[#E5E0D8] text-[#1C1917]';
  const mutedClass = isDarkRoom ? 'text-[#B4BCCB]' : 'text-[#57534E]';

  return (
    <div id="portal-answering" className={`rounded-xl border p-4 shadow-xs ${surfaceClass}`}>
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-black/10">
        <div>
          <div className={`text-xs font-mono-tabular ${mutedClass}`}>
            {t.answering.tapeLabel} · {machine.durationSec}s
          </div>
          <h3 className="text-base font-semibold tracking-tight">
            {ownerName} · {t.answering.title}
          </h3>
        </div>

        <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-black/10 bg-black/5">
          <span
            className={`w-3.5 h-3.5 rounded-full border-2 border-current flex items-center justify-center ${
              isPlaying ? 'animate-spin' : ''
            }`}
          >
            <span className="w-1 h-1 rounded-full bg-current" />
          </span>
          <span className="w-4 h-0.5 bg-current opacity-35" />
          <span
            className={`w-3.5 h-3.5 rounded-full border-2 border-current flex items-center justify-center ${
              isPlaying ? 'animate-spin' : ''
            }`}
          >
            <span className="w-1 h-1 rounded-full bg-current" />
          </span>
        </div>
      </div>

      {canEdit ? (
        <textarea
          rows={2}
          value={greetingDraft}
          onChange={(e) => {
            setGreetingDraft(e.target.value);
            onSaveGreetingAudio(machine.audioDataUrl ?? '', machine.durationSec, e.target.value);
          }}
          className={`mt-3 w-full px-2.5 py-2 text-xs leading-relaxed rounded-lg border border-black/10 bg-black/5 focus:outline-none ${mutedClass}`}
        />
      ) : (
        <p className={`mt-3 text-sm leading-relaxed italic ${mutedClass}`}>
          &ldquo;{machine.greetingText}&rdquo;
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleTogglePlay}
          className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg text-xs font-medium bg-[#2F6B4F] text-white hover:bg-[#265840] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {isPlaying ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          {isPlaying ? t.answering.stopTape : t.answering.playGreeting}
        </button>

        <button
          type="button"
          onClick={() => setShowLeaveForm((prev) => !prev)}
          className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            isDarkRoom
              ? 'border-[#4A5568] hover:bg-white/5 text-[#F4F1EA]'
              : 'border-[#D9D2C7] hover:bg-[#F3EFE7] text-[#1C1917]'
          }`}
        >
          <MessageSquarePlus className="w-3.5 h-3.5" />
          {t.answering.leaveMessage}
        </button>

        {canEdit && (
          <button
            type="button"
            onClick={isRecording ? handleStopRecording : handleStartRecording}
            className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isRecording
                ? 'bg-[#C25934] border-[#C25934] text-white'
                : isDarkRoom
                ? 'border-[#4A5568] hover:bg-white/5 text-[#F4F1EA]'
                : 'border-[#D9D2C7] hover:bg-[#F3EFE7] text-[#1C1917]'
            }`}
          >
            {isRecording ? <Square className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
            {isRecording ? t.answering.stopRecording : t.answering.recordGreeting}
          </button>
        )}
      </div>

      {machine.audioDataUrl && (
        <div className={`mt-2 flex items-center gap-1.5 text-xs ${mutedClass}`}>
          <Volume2 className="w-3.5 h-3.5" />
          <span>
            {t.answering.realAudioSaved} ({machine.recordedDate})
          </span>
        </div>
      )}

      {recordError && <p className="mt-2 text-xs text-[#C25934]">{recordError}</p>}

      {showLeaveForm && (
        <form onSubmit={handleSubmitTape} className="mt-3 pt-3 border-t border-black/10 space-y-2">
          <input
            type="text"
            placeholder={t.answering.senderPlaceholder}
            value={senderName}
            onChange={(e) => setSenderName(e.target.value)}
            className="w-full px-3 py-2 text-xs rounded-lg border border-black/15 bg-white text-[#1C1917]"
            required
          />
          <textarea
            rows={2}
            placeholder={t.answering.msgPlaceholder}
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            className="w-full px-3 py-2 text-xs rounded-lg border border-black/15 bg-white text-[#1C1917]"
            required
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowLeaveForm(false)}
              className={`px-3 py-1.5 text-xs rounded-lg ${mutedClass} hover:underline cursor-pointer`}
            >
              {t.modals.cancel}
            </button>
            <button
              type="submit"
              className="px-3 py-1.5 text-xs font-medium rounded-lg bg-[#2F6B4F] text-white hover:bg-[#265840] cursor-pointer"
            >
              {t.answering.saveTape}
            </button>
          </div>
        </form>
      )}

      {machine.messages.length > 0 && (
        <div className="mt-3 pt-3 border-t border-black/10 space-y-2">
          <div className={`text-xs font-medium ${mutedClass}`}>
            {t.answering.recentTapes} ({machine.messages.length})
          </div>
          {machine.messages.slice(0, 2).map((msg) => (
            <div key={msg.id} className="text-xs leading-relaxed">
              <span className="font-medium">{msg.sender}</span>
              <span className={`mx-1.5 ${mutedClass}`}>·</span>
              <span className={`font-mono-tabular ${mutedClass}`}>{msg.date}</span>
              <p className={`mt-0.5 ${mutedClass}`}>&ldquo;{msg.transcript}&rdquo;</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
