import React, { useState } from 'react';
import { Lock, Globe, Send, X } from 'lucide-react';
import type { AccessMode, CompanionMessage, PersonalSite } from '../types.ts';
import { TRANSLATIONS, type Language } from '../i18n.ts';
import { CompanionSvg } from './ArtworkSvg.tsx';

interface MemoryCompanionDrawerProps {
  site: PersonalSite;
  lang?: Language;
  accessMode: AccessMode;
  onSwitchAccessMode: (mode: AccessMode) => void;
  onSelectEntryTitle: (title: string) => void;
  onClose?: () => void;
  isEmbedded?: boolean;
}

export const MemoryCompanionDrawer: React.FC<MemoryCompanionDrawerProps> = ({
  site,
  lang = 'en',
  accessMode,
  onSwitchAccessMode,
  onSelectEntryTitle,
  onClose,
  isEmbedded = false,
}) => {
  const t = TRANSLATIONS[lang];
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<CompanionMessage[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const effectiveMode: AccessMode = site.isOwnedByUser ? accessMode : 'visitor';
  const starterQuestions =
    effectiveMode === 'owner' ? t.companion.startersOwner : t.companion.startersVisitor;

  const askCompanion = async (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed || isLoading) return;

    setErrorMsg(null);
    const userMsg: CompanionMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
      mode: effectiveMode,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setIsLoading(true);

    const publicEntries = site.entries
      .filter((e) => e.visibility === 'public')
      .map((e) => ({
        id: e.id,
        title: e.title,
        content: e.content,
        date: e.date,
        location: e.location,
        visibility: e.visibility,
        livingPageTitle: site.livingPages.find((p) => p.id === e.livingPageId)?.title,
      }));

    const privateEntries =
      effectiveMode === 'owner'
        ? site.entries
            .filter((e) => e.visibility === 'private')
            .map((e) => ({
              id: e.id,
              title: e.title,
              content: e.content,
              date: e.date,
              location: e.location,
              visibility: e.visibility,
              livingPageTitle: site.livingPages.find((p) => p.id === e.livingPageId)?.title,
            }))
        : undefined;

    try {
      const languageHint =
        lang === 'zh'
          ? `${trimmed} (Please reply in natural warm Chinese.)`
          : trimmed;

      const res = await fetch('/api/companion/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: effectiveMode,
          siteTitle: site.title,
          ownerName: site.ownerName,
          handle: site.handle,
          petName: site.companion.name,
          petSpecies: site.companion.species,
          question: languageHint,
          publicEntries,
          privateEntries,
          friendLinks: site.friendDoors,
          preservationEnabled: site.preservation.enabled,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not reach Memory Companion.');
        setIsLoading(false);
        return;
      }

      const replyMsg: CompanionMessage = {
        id: `c-${Date.now()}`,
        role: 'companion',
        text: data.reply,
        mode: effectiveMode,
        citedTitles: data.citedTitles,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, replyMsg]);
    } catch {
      setErrorMsg('Network error reaching the Memory Companion service.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      className={`flex flex-col bg-[#FFFDF9] border border-[#E5E0D8] rounded-2xl shadow-sm overflow-hidden ${
        isEmbedded ? 'h-full' : 'w-full max-w-md max-h-[80vh]'
      }`}
    >
      <div className="px-4 py-3.5 border-b border-[#E5E0D8] flex items-center justify-between gap-3 bg-[#F6F1E7]">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-xl bg-white border border-[#E5E0D8] flex items-center justify-center shrink-0">
            <CompanionSvg species={site.companion.species} className="w-9 h-9" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h3 className="text-sm font-semibold text-[#1C1917] truncate">
                {site.companion.name}
              </h3>
              <span className="text-xs text-[#57534E] whitespace-nowrap">
                · {t.companion.title}
              </span>
            </div>
            <p className="text-xs text-[#57534E] truncate">{site.companion.currentAction}</p>
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-2 rounded-lg text-[#57534E] hover:text-[#1C1917] hover:bg-black/5 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="px-4 py-2.5 border-b border-[#E5E0D8] bg-[#FAF8F4] flex items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 text-xs text-[#57534E] min-w-0">
          {effectiveMode === 'owner' ? (
            <>
              <Lock className="w-3.5 h-3.5 text-[#2F6B4F] shrink-0" />
              <span className="truncate">{t.companion.ownerStatus}</span>
            </>
          ) : (
            <>
              <Globe className="w-3.5 h-3.5 text-[#C25934] shrink-0" />
              <span className="truncate">{t.companion.visitorStatus}</span>
            </>
          )}
        </div>

        {site.isOwnedByUser && (
          <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#EAE4D8] shrink-0">
            <button
              type="button"
              onClick={() => onSwitchAccessMode('owner')}
              className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                effectiveMode === 'owner'
                  ? 'bg-white text-[#1C1917] shadow-xs'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              {t.modes.owner}
            </button>
            <button
              type="button"
              onClick={() => onSwitchAccessMode('visitor')}
              className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                effectiveMode === 'visitor'
                  ? 'bg-white text-[#1C1917] shadow-xs'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              {t.modes.visitor}
            </button>
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3 min-h-[220px] max-h-[340px]">
        {messages.length === 0 ? (
          <div className="space-y-3">
            <p className="text-sm text-[#57534E] leading-relaxed">
              {effectiveMode === 'owner' ? t.companion.emptyOwner : t.companion.emptyVisitor}
            </p>
            <div className="space-y-1.5">
              <div className="text-xs font-medium text-[#78716C]">{t.companion.tryAsking}</div>
              <div className="flex flex-col gap-1.5">
                {starterQuestions.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => askCompanion(q)}
                    className="text-left text-xs px-3 py-2 rounded-lg border border-[#E5E0D8] bg-white hover:bg-[#F3EFE7] text-[#1C1917] transition-colors cursor-pointer"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[88%] rounded-xl px-3.5 py-2.5 text-sm leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-[#2F6B4F] text-white'
                    : 'bg-[#F3EFE7] text-[#1C1917] border border-[#E5E0D8]'
                }`}
              >
                <p>{msg.text}</p>
                {msg.citedTitles && msg.citedTitles.length > 0 && (
                  <div className="mt-2 pt-2 border-t border-black/10 flex flex-wrap gap-1.5">
                    {msg.citedTitles.map((title) => (
                      <button
                        key={title}
                        type="button"
                        onClick={() => onSelectEntryTitle(title)}
                        className="text-xs underline underline-offset-2 text-[#2F6B4F] hover:text-[#1F4A36] cursor-pointer"
                      >
                        {t.companion.openEntry} &ldquo;{title}&rdquo;
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <span className="mt-1 text-[11px] font-mono-tabular text-[#78716C]">
                {msg.mode === 'owner' ? t.modes.owner : t.modes.visitor} · {msg.timestamp}
              </span>
            </div>
          ))
        )}

        {isLoading && (
          <div className="text-xs text-[#57534E] italic">{t.companion.thinking}</div>
        )}

        {errorMsg && (
          <div className="p-3 rounded-lg border border-[#C25934]/30 bg-[#C25934]/10 text-xs text-[#9B3F1E]">
            {errorMsg}
          </div>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          askCompanion(input);
        }}
        className="p-3 border-t border-[#E5E0D8] bg-white flex items-center gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            effectiveMode === 'owner' ? t.companion.inputOwner : t.companion.inputVisitor
          }
          className="flex-1 px-3 py-2 text-sm rounded-lg border border-[#D9D2C7] focus:outline-none focus:ring-2 focus:ring-[#2F6B4F]/40"
        />
        <button
          type="submit"
          disabled={isLoading || !input.trim()}
          aria-label="Send message"
          className="min-w-[40px] min-h-[40px] px-3 rounded-lg bg-[#2F6B4F] text-white hover:bg-[#265840] disabled:opacity-45 flex items-center justify-center transition-colors cursor-pointer"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
};
