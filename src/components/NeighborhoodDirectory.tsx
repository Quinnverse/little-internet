import React from 'react';
import { ArrowLeft, ArrowRight, Compass, Flame, Shuffle } from 'lucide-react';
import type { PersonalSite } from '../types.ts';
import { CompanionSvg, PlantSvg } from './ArtworkSvg.tsx';

interface WebringStripProps {
  sites: PersonalSite[];
  currentSite: PersonalSite;
  onNavigateSite: (siteId: string) => void;
  onOpenDirectory: () => void;
}

export const WebringStrip: React.FC<WebringStripProps> = ({
  sites,
  currentSite,
  onNavigateSite,
  onOpenDirectory,
}) => {
  const idx = sites.findIndex((s) => s.id === currentSite.id);
  const prevSite = sites[(idx - 1 + sites.length) % sites.length];
  const nextSite = sites[(idx + 1) % sites.length];

  const handleRandom = () => {
    const others = sites.filter((s) => s.id !== currentSite.id);
    if (others.length === 0) return;
    const pick = others[Math.floor(Math.random() * others.length)];
    onNavigateSite(pick.id);
  };

  return (
    <div className="rounded-xl border border-[#E5E0D8] bg-[#FFFDF9] px-5 py-4 flex flex-col md:flex-row items-center justify-between gap-4">
      <div className="flex flex-wrap items-center gap-3 text-xs text-[#57534E]">
        <span className="font-semibold text-[#1C1917]">Little Internet Webring</span>
        <span aria-hidden="true">·</span>
        <span className="font-mono-tabular">
          Visitor #{String(currentSite.hitCount).padStart(6, '0')}
        </span>
        <span aria-hidden="true">·</span>
        <span>No algorithms, just linked corners</span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => onNavigateSite(prevSite.id)}
          className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg border border-[#D9D2C7] bg-white hover:bg-[#F3EFE7] text-xs font-medium text-[#1C1917] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Prev: {prevSite.ownerName}
        </button>

        <button
          type="button"
          onClick={handleRandom}
          className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg bg-[#2F6B4F] hover:bg-[#265840] text-xs font-medium text-white whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Shuffle className="w-3.5 h-3.5" />
          Random Roam
        </button>

        <button
          type="button"
          onClick={() => onNavigateSite(nextSite.id)}
          className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg border border-[#D9D2C7] bg-white hover:bg-[#F3EFE7] text-xs font-medium text-[#1C1917] whitespace-nowrap shrink-0 cursor-pointer"
        >
          Next: {nextSite.ownerName}
          <ArrowRight className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={onOpenDirectory}
          className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg border border-[#D9D2C7] bg-white hover:bg-[#F3EFE7] text-xs font-medium text-[#57534E] hover:text-[#1C1917] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Compass className="w-3.5 h-3.5" />
          All Sites
        </button>
      </div>
    </div>
  );
};

interface NeighborhoodDirectoryProps {
  sites: PersonalSite[];
  currentSiteId: string;
  onVisitSite: (siteId: string) => void;
}

export const NeighborhoodDirectory: React.FC<NeighborhoodDirectoryProps> = ({
  sites,
  currentSiteId,
  onVisitSite,
}) => {
  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-4 border-b border-[#E5E0D8]">
        <div>
          <h2 className="text-2xl md:text-3xl font-semibold tracking-tight text-[#1C1917]">
            Neighborhood Street
          </h2>
          <p className="mt-1 text-sm text-[#57534E] max-w-2xl">
            Walk from one personal corner to the next. Sites are listed chronologically without follower rankings or feed algorithms.
          </p>
        </div>
        <div className="text-xs font-mono-tabular text-[#57534E]">
          {sites.length} active corners in ring
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {sites.map((site) => {
          const isCurrent = site.id === currentSiteId;
          const publicCount = site.entries.filter((e) => e.visibility === 'public').length;
          return (
            <div
              key={site.id}
              className={`rounded-2xl border p-5 flex flex-col justify-between transition-colors ${
                isCurrent
                  ? 'border-[#2F6B4F] bg-[#F4F8F5]'
                  : 'border-[#E5E0D8] bg-[#FFFDF9] hover:border-[#CFC7BA]'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-mono-tabular text-[#57534E] truncate">
                      {site.handle}
                      {site.isOwnedByUser ? ' · Yours' : ''}
                    </div>
                    <h3 className="mt-1 text-lg font-semibold tracking-tight text-[#1C1917]">
                      {site.title}
                    </h3>
                  </div>
                  <div className="w-11 h-11 rounded-xl bg-white border border-[#E5E0D8] flex items-center justify-center shrink-0">
                    <CompanionSvg species={site.companion.species} className="w-9 h-9" />
                  </div>
                </div>

                <p className="mt-2.5 text-sm text-[#57534E] leading-relaxed">
                  {site.subtitle}
                </p>

                {site.preservation.enabled && (
                  <div className="mt-3 inline-flex items-center gap-1.5 text-xs text-[#8A6218]">
                    <Flame className="w-3.5 h-3.5" />
                    <span>Open Memory Archive</span>
                  </div>
                )}
              </div>

              <div className="mt-5 pt-4 border-t border-[#E5E0D8] flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  {site.garden.plants[0] && (
                    <PlantSvg
                      species={site.garden.plants[0].species}
                      stage={site.garden.plants[0].stage}
                      className="w-8 h-8 shrink-0"
                    />
                  )}
                  <div className="text-xs font-mono-tabular text-[#57534E]">
                    {publicCount} public notes · {site.garden.plants.length} plants
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onVisitSite(site.id)}
                  className={`px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    isCurrent
                      ? 'bg-[#EAE4D8] text-[#1C1917]'
                      : 'bg-[#2F6B4F] text-white hover:bg-[#265840]'
                  }`}
                >
                  {isCurrent ? 'Currently Here' : 'Visit Corner'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
