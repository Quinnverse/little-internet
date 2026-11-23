import React, { useState } from 'react';
import {
  Check,
  Droplets,
  EyeOff,
  Flame,
  Home,
  Link2,
  Lock,
  Rss,
} from 'lucide-react';
import type {
  AccessMode,
  GuestbookEntry,
  MemoryEntry,
  PersonalSite,
  WebsiteConfig,
  WebsitePresentation,
} from '../types.ts';
import { CompanionSvg, PlantSvg, PolaroidIllustration } from './ArtworkSvg.tsx';
import { AnsweringMachineCard } from './AnsweringMachineCard.tsx';
import { MusicBoxCard } from './MusicBoxCard.tsx';
import { KeepsakeSvg } from './MiniatureHouse.tsx';

interface PersonalWebsiteViewProps {
  site: PersonalSite;
  accessMode: AccessMode;
  onUpdateWebsite: (updates: Partial<WebsiteConfig>) => void;
  onSelectEntry: (entry: MemoryEntry) => void;
  onSignGuestbook: (
    author: string,
    message: string,
    stamp: GuestbookEntry['stamp'],
    isTribute: boolean
  ) => void;
  onToggleGuestbookApproval: (entryId: string) => void;
  onVisitNeighbor: (siteId: string) => void;
  onWaterGarden: () => void;
  onSaveGreetingAudio: (audioDataUrl: string, durationSec: number, greetingText: string) => void;
  onLeaveTapeMessage: (sender: string, transcript: string) => void;
  onOpenExport: () => void;
  onReturnToHouse: () => void;
}

const PRESENTATION_OPTIONS: { id: WebsitePresentation; label: string }[] = [
  { id: 'scrapbook', label: 'Scrapbook' },
  { id: 'journal', label: 'Journal' },
  { id: 'retro-web', label: 'Retro Web' },
];

const STAMP_OPTIONS: { id: GuestbookEntry['stamp']; label: string }[] = [
  { id: 'leaf', label: 'Pressed Leaf' },
  { id: 'tea', label: 'Warm Tea' },
  { id: 'camera', label: '35mm Film' },
  { id: 'mail', label: 'Postcard' },
  { id: 'candle', label: 'Candle' },
];

export const PersonalWebsiteView: React.FC<PersonalWebsiteViewProps> = ({
  site,
  accessMode,
  onUpdateWebsite,
  onSelectEntry,
  onSignGuestbook,
  onToggleGuestbookApproval,
  onVisitNeighbor,
  onWaterGarden,
  onSaveGreetingAudio,
  onLeaveTapeMessage,
  onOpenExport,
  onReturnToHouse,
}) => {
  const canEdit = site.isOwnedByUser && accessMode === 'owner';
  const [selectedPageId, setSelectedPageId] = useState<string>('all');
  const [gbAuthor, setGbAuthor] = useState('');
  const [gbMessage, setGbMessage] = useState('');
  const [gbStamp, setGbStamp] = useState<GuestbookEntry['stamp']>('leaf');
  const [gbTribute, setGbTribute] = useState(site.preservation.enabled);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const presentation = site.website.presentation;

  const visibleEntries = site.entries
    .filter((entry) => entry.visibility === 'public' || canEdit)
    .filter((entry) => selectedPageId === 'all' || entry.livingPageId === selectedPageId)
    .sort((a, b) => b.date.localeCompare(a.date));

  const visibleGuestbook = site.guestbook.filter((g) => g.approved || canEdit);

  const copyPermalink = (entryId: string) => {
    const url = `${window.location.origin}/#site=${site.id}&entry=${entryId}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedId(entryId);
    window.setTimeout(() => setCopiedId(null), 1800);
  };

  const handleSubmitGuestbook = (e: React.FormEvent) => {
    e.preventDefault();
    if (!gbAuthor.trim() || !gbMessage.trim()) return;
    onSignGuestbook(gbAuthor.trim(), gbMessage.trim(), gbStamp, gbTribute);
    setGbAuthor('');
    setGbMessage('');
  };

  const GuestbookBlock = (
    <section className="rounded-xl border border-[#E5E0D8] bg-[#FFFDF9] p-6 space-y-4">
      <div className="pb-3 border-b border-[#E5E0D8] flex items-center justify-between">
        <div>
          <h3 className="text-lg font-semibold text-[#1C1917]">Visitor Guestbook</h3>
          <p className="text-xs text-[#57534E]">
            Leave a note for {site.ownerName}. Synced with your open web archive.
          </p>
        </div>
        <span className="text-xs font-mono-tabular text-[#57534E]">
          {visibleGuestbook.length} notes
        </span>
      </div>

      <form onSubmit={handleSubmitGuestbook} className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="text"
            placeholder="Your name or handle"
            value={gbAuthor}
            onChange={(e) => setGbAuthor(e.target.value)}
            className="px-3.5 py-2 text-sm rounded-lg border border-[#D9D2C7] bg-white"
            required
          />
          <select
            value={gbStamp}
            onChange={(e) => setGbStamp(e.target.value as GuestbookEntry['stamp'])}
            aria-label="Choose stamp"
            className="px-3.5 py-2 text-sm rounded-lg border border-[#D9D2C7] bg-white"
          >
            {STAMP_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                Stamp: {opt.label}
              </option>
            ))}
          </select>
        </div>

        <textarea
          rows={2}
          placeholder="Leave a message..."
          value={gbMessage}
          onChange={(e) => setGbMessage(e.target.value)}
          className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#D9D2C7] bg-white"
          required
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          {site.preservation.allowTributeCandles ? (
            <label className="inline-flex items-center gap-2 text-xs text-[#57534E] cursor-pointer">
              <input
                type="checkbox"
                checked={gbTribute}
                onChange={(e) => setGbTribute(e.target.checked)}
              />
              <Flame className="w-3.5 h-3.5 text-[#D9A441]" />
              Light a memory candle
            </label>
          ) : (
            <span />
          )}

          <button
            type="submit"
            className="px-4 py-2 min-h-[40px] text-xs font-medium rounded-lg bg-[#2F6B4F] text-white hover:bg-[#265840] cursor-pointer"
          >
            Sign Guestbook
          </button>
        </div>
      </form>

      <div className="divide-y divide-[#EFECE6]">
        {visibleGuestbook.map((item) => (
          <div key={item.id} className="py-3 flex items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#57534E]">
                <span className="font-semibold text-[#1C1917]">{item.author}</span>
                <span>·</span>
                <span className="font-mono-tabular">{item.date}</span>
                <span>·</span>
                <span>{item.stamp}</span>
                {item.isTribute && (
                  <>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1 text-[#9A6E1C]">
                      <Flame className="w-3 h-3" />
                      Candle lit
                    </span>
                  </>
                )}
              </div>
              <p className="mt-1 text-sm text-[#292524]">{item.message}</p>
            </div>

            {canEdit && (
              <button
                type="button"
                onClick={() => onToggleGuestbookApproval(item.id)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg border border-[#D9D2C7] hover:bg-[#F3EFE7] text-[#57534E] shrink-0 cursor-pointer"
              >
                {item.approved ? (
                  <>
                    <EyeOff className="w-3.5 h-3.5" />
                    Hide
                  </>
                ) : (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#2F6B4F]" />
                    Show
                  </>
                )}
              </button>
            )}
          </div>
        ))}
      </div>
    </section>
  );

  return (
    <div className="space-y-6">
      {/* Website Presentation Switcher Bar */}
      <div className="rounded-xl border border-[#E5E0D8] bg-[#FFFDF9] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-[#57534E]">Website Form:</span>
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#EFEAE0]">
            {PRESENTATION_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdateWebsite({ presentation: opt.id })}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  presentation === opt.id
                    ? 'bg-white text-[#1C1917] shadow-xs'
                    : 'text-[#57534E] hover:text-[#1C1917]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onReturnToHouse}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#D9D2C7] bg-white hover:bg-[#F3EFE7] text-[#1C1917] cursor-pointer"
          >
            <Home className="w-3.5 h-3.5" />
            Step Back Inside House
          </button>
          <button
            type="button"
            onClick={onOpenExport}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-[#2F6B4F] text-white hover:bg-[#265840] cursor-pointer"
          >
            <Rss className="w-3.5 h-3.5" />
            Export HTML &amp; RSS
          </button>
        </div>
      </div>

      {/* Living Page Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#EFEAE0] w-fit">
        <button
          type="button"
          onClick={() => setSelectedPageId('all')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            selectedPageId === 'all'
              ? 'bg-white text-[#1C1917] shadow-xs'
              : 'text-[#57534E] hover:text-[#1C1917]'
          }`}
        >
          All Living Pages
        </button>
        {site.livingPages.map((page) => (
          <button
            key={page.id}
            type="button"
            onClick={() => setSelectedPageId(page.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedPageId === page.id
                ? 'bg-white text-[#1C1917] shadow-xs'
                : 'text-[#57534E] hover:text-[#1C1917]'
            }`}
          >
            {page.title}
          </button>
        ))}
      </div>

      {site.preservation.enabled && (
        <div className="rounded-xl border border-[#D9A441]/40 bg-[#FAF3E3] p-5 text-[#3F3116]">
          <div className="text-xs font-mono-tabular text-[#8A6218]">
            Open Memory Archive · Preserved since {site.preservation.preservedSince ?? '2026'}
          </div>
          <p className="mt-1.5 text-sm leading-relaxed">{site.preservation.dedication}</p>
        </div>
      )}

      {/* PRESENTATION 1: SCRAPBOOK (Polaroids, stickers, keepsake objects, tactile cards) */}
      {presentation === 'scrapbook' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-[#E5E0D8] p-6 canvas-paper-scrapbook">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {visibleEntries.map((entry, idx) => {
                const page = site.livingPages.find((p) => p.id === entry.livingPageId);
                const tilt = idx % 2 === 0 ? '-rotate-1' : 'rotate-1';
                return (
                  <article
                    key={entry.id}
                    className={`rounded-xl border border-[#E5E0D8] bg-[#FFFDF9] p-4 shadow-sm hover:shadow-md transition-all ${tilt} hover:rotate-0`}
                  >
                    <div
                      className="mx-auto -mt-6 mb-3 w-16 h-3 rounded-xs opacity-75"
                      style={{ backgroundColor: page?.accentColor ?? '#2F6B4F' }}
                    />

                    {(entry.imageDataUrl || entry.illustrationPreset) && (
                      <div className="mb-3 rounded-lg overflow-hidden border border-[#E5E0D8]">
                        {entry.imageDataUrl ? (
                          <img
                            src={entry.imageDataUrl}
                            alt={entry.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-40 object-cover"
                          />
                        ) : entry.illustrationPreset ? (
                          <PolaroidIllustration
                            preset={entry.illustrationPreset}
                            className="w-full h-40"
                          />
                        ) : null}
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2 text-xs font-mono-tabular text-[#57534E]">
                      <span>
                        {entry.date} · {page?.title ?? entry.kind}
                      </span>
                      {entry.keepsake && (
                        <KeepsakeSvg kind={entry.keepsake.kind} className="w-6 h-6 shrink-0" />
                      )}
                    </div>

                    <h3 className="mt-1.5 text-lg font-semibold text-[#1C1917]">
                      <button
                        type="button"
                        onClick={() => onSelectEntry(entry)}
                        className="text-left hover:text-[#2F6B4F] cursor-pointer"
                      >
                        {entry.title}
                      </button>
                    </h3>

                    <p className="mt-1.5 text-xs text-[#57534E] leading-relaxed line-clamp-3">
                      {entry.content}
                    </p>
                  </article>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8">{GuestbookBlock}</div>
            <div className="lg:col-span-4 space-y-4">
              <div className="rounded-xl border border-[#E5E0D8] bg-[#FFFDF9] p-5">
                <h3 className="text-base font-semibold">Corners I Love</h3>
                <div className="mt-3 space-y-2">
                  {site.friendDoors.map((d) => (
                    <button
                      key={d.targetSiteId}
                      type="button"
                      onClick={() => onVisitNeighbor(d.targetSiteId)}
                      className="w-full text-left p-2.5 rounded-lg border border-[#E5E0D8] hover:bg-[#F3EFE7] cursor-pointer"
                    >
                      <div className="text-xs font-semibold">{d.title}</div>
                      <div className="text-[11px] font-mono-tabular text-[#57534E]">{d.handle}</div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PRESENTATION 2: JOURNAL (Refined editorial long-form monograph) */}
      {presentation === 'journal' && (
        <div className="max-w-3xl mx-auto space-y-8">
          {visibleEntries.map((entry) => {
            const page = site.livingPages.find((p) => p.id === entry.livingPageId);
            return (
              <article
                key={entry.id}
                className="rounded-xl border border-[#E5E0D8] bg-[#FFFDF9] p-7 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono-tabular text-[#57534E]">
                  <div>
                    <span>{entry.date}</span>
                    <span className="mx-1.5">·</span>
                    <span>{page?.title ?? entry.kind}</span>
                    {entry.location && (
                      <>
                        <span className="mx-1.5">·</span>
                        <span>{entry.location}</span>
                      </>
                    )}
                    {entry.visibility === 'private' && (
                      <>
                        <span className="mx-1.5">·</span>
                        <span className="inline-flex items-center gap-1 text-[#C25934]">
                          <Lock className="w-3 h-3" />
                          Private
                        </span>
                      </>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => copyPermalink(entry.id)}
                    className="inline-flex items-center gap-1 hover:text-[#1C1917] cursor-pointer"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    {copiedId === entry.id ? 'Copied URL' : 'Permalink'}
                  </button>
                </div>

                <h2 className="text-2xl font-semibold tracking-tight text-[#1C1917]">
                  <button
                    type="button"
                    onClick={() => onSelectEntry(entry)}
                    className="text-left hover:text-[#2F6B4F] cursor-pointer"
                  >
                    {entry.title}
                  </button>
                </h2>

                {(entry.imageDataUrl || entry.illustrationPreset) && (
                  <div className="rounded-xl overflow-hidden border border-[#E5E0D8]">
                    {entry.imageDataUrl ? (
                      <img
                        src={entry.imageDataUrl}
                        alt={entry.title}
                        referrerPolicy="no-referrer"
                        className="w-full max-h-80 object-cover"
                      />
                    ) : entry.illustrationPreset ? (
                      <PolaroidIllustration preset={entry.illustrationPreset} className="w-full h-56" />
                    ) : null}
                  </div>
                )}

                <p className="text-base leading-relaxed text-[#292524]">{entry.content}</p>

                {entry.keepsake && (
                  <div className="pt-3 border-t border-[#EFECE6] flex items-center gap-2.5 text-xs text-[#57534E]">
                    <KeepsakeSvg kind={entry.keepsake.kind} className="w-6 h-6" />
                    <span>
                      Kept in room as <strong>{entry.keepsake.label}</strong> ({entry.keepsake.placement})
                    </span>
                  </div>
                )}
              </article>
            );
          })}

          {GuestbookBlock}
        </div>
      )}

      {/* PRESENTATION 3: RETRO WEB (Classic 3-column Qzone / GeoCities portal with Music Box & Garden) */}
      {presentation === 'retro-web' && (
        <div className="space-y-5">
          <div className="rounded-xl border border-[#D8CEBF] bg-[#F3EFE7] px-4 py-2.5 text-xs text-[#57534E]">
            {site.website.marqueeText}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Portal Column */}
            <aside className="lg:col-span-3 space-y-5">
              <div className="rounded-xl border border-[#E5E0D8] bg-[#FFFDF9] p-5 space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-xl bg-[#FAF8F4] border border-[#E5E0D8] flex items-center justify-center shrink-0">
                    <CompanionSvg species={site.companion.species} className="w-9 h-9" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold truncate">{site.ownerName}</div>
                    <div className="text-xs font-mono-tabular text-[#57534E] truncate">
                      {site.location}
                    </div>
                  </div>
                </div>
                <div className="pt-3 border-t border-[#EFECE6] text-xs font-mono-tabular text-[#57534E] space-y-1">
                  <div className="flex justify-between">
                    <span>Hit Counter</span>
                    <span>{String(site.hitCount).padStart(6, '0')}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Plants Kept</span>
                    <span>{site.garden.plants.length}</span>
                  </div>
                </div>
              </div>

              <MusicBoxCard
                track={site.website.musicTrack}
                canEdit={canEdit}
                onChangeTrack={(musicTrack) => onUpdateWebsite({ musicTrack })}
              />

              <div className="rounded-xl border border-[#E5E0D8] bg-[#FFFDF9] p-5">
                <div className="text-sm font-semibold">Corners I Love</div>
                <div className="mt-2.5 space-y-2">
                  {site.friendDoors.map((d) => (
                    <button
                      key={d.targetSiteId}
                      type="button"
                      onClick={() => onVisitNeighbor(d.targetSiteId)}
                      className="w-full text-left p-2.5 rounded-lg border border-[#E5E0D8] hover:bg-[#F3EFE7] cursor-pointer"
                    >
                      <div className="text-xs font-semibold">{d.title}</div>
                      <div className="text-[11px] font-mono-tabular text-[#57534E]">{d.handle}</div>
                    </button>
                  ))}
                </div>
              </div>
            </aside>

            {/* Center Portal Column */}
            <div className="lg:col-span-6 space-y-5">
              {visibleEntries.map((entry) => {
                const page = site.livingPages.find((p) => p.id === entry.livingPageId);
                return (
                  <article
                    key={entry.id}
                    className="rounded-xl border border-[#E5E0D8] bg-[#FFFDF9] p-5 space-y-2.5"
                  >
                    <div className="text-xs font-mono-tabular text-[#57534E]">
                      {entry.date} · {page?.title ?? entry.kind}
                      {entry.visibility === 'private' ? ' · Private' : ''}
                    </div>
                    <h3 className="text-lg font-semibold">
                      <button
                        type="button"
                        onClick={() => onSelectEntry(entry)}
                        className="text-left hover:text-[#2F6B4F] cursor-pointer"
                      >
                        {entry.title}
                      </button>
                    </h3>
                    <p className="text-sm text-[#292524] leading-relaxed">{entry.content}</p>
                  </article>
                );
              })}

              {GuestbookBlock}
            </div>

            {/* Right Portal Column */}
            <aside className="lg:col-span-3 space-y-5">
              <AnsweringMachineCard
                machine={site.answeringMachine}
                ownerName={site.ownerName}
                canEdit={canEdit}
                accessMode={accessMode}
                onSaveGreetingAudio={onSaveGreetingAudio}
                onLeaveTapeMessage={onLeaveTapeMessage}
              />

              <div className="rounded-xl border border-[#E5E0D8] bg-[#FFFDF9] p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold">Webgarden</h3>
                  <button
                    type="button"
                    onClick={onWaterGarden}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#2F6B4F] text-white text-xs font-medium cursor-pointer"
                  >
                    <Droplets className="w-3 h-3" />
                    Water
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {site.garden.plants.slice(0, 6).map((p) => (
                    <div key={p.id} className="rounded-lg bg-[#F6F2EA] p-2 text-center">
                      <PlantSvg species={p.species} stage={p.stage} className="w-10 h-10 mx-auto" />
                      <div className="text-[10px] font-medium truncate">{p.name}</div>
                    </div>
                  ))}
                </div>
              </div>
            </aside>
          </div>
        </div>
      )}
    </div>
  );
};
