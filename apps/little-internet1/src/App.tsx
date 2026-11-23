import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Compass,
  Globe,
  Home,
  MessageCircle,
  Plus,
  Settings,
} from 'lucide-react';
import { INITIAL_SITES } from './data/neighborhood.ts';
import type {
  AccessMode,
  AppSection,
  CabinConfig,
  CompanionProfile,
  EntryKind,
  GardenPlant,
  GuestbookEntry,
  KeepsakeObject,
  KeepsakePlacement,
  MemoryEntry,
  PersonalSite,
  Visibility,
  WebsiteConfig,
} from './types.ts';
import { CompanionSvg } from './components/ArtworkSvg.tsx';
import { MiniatureHouse } from './components/MiniatureHouse.tsx';
import { PersonalWebsiteView } from './components/PersonalWebsiteView.tsx';
import { NeighborhoodDirectory, WebringStrip } from './components/NeighborhoodDirectory.tsx';
import { MemoryCompanionDrawer } from './components/MemoryCompanionDrawer.tsx';
import {
  CustomizeSpaceModal,
  EntryDetailModal,
  ExportPanel,
  NewMemoryModal,
} from './components/Modals.tsx';

const STORAGE_KEY = 'little_internet_house_v3';

const PLANT_SPECIES: GardenPlant['species'][] = [
  'sprout',
  'camellia',
  'fern',
  'hydrangea',
  'sunflower',
  'bonsai',
];

function loadInitialSites(): PersonalSite[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as PersonalSite[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((site) => {
          const fallback = INITIAL_SITES.find((s) => s.id === site.id) ?? INITIAL_SITES[0];
          return {
            ...fallback,
            ...site,
            website: site.website ?? fallback.website,
            cabin: site.cabin ?? fallback.cabin,
            companion: {
              ...fallback.companion,
              ...site.companion,
            },
          };
        });
      }
    }
  } catch {
    // Ignore malformed storage
  }
  return INITIAL_SITES;
}

export default function App() {
  const [sites, setSites] = useState<PersonalSite[]>(loadInitialSites);
  const [currentSiteId, setCurrentSiteId] = useState<string>('qing');
  const [activeSection, setActiveSection] = useState<AppSection>('house');
  const [accessMode, setAccessMode] = useState<AccessMode>('owner');

  // Track which neighbor doors have been knocked & entered this session
  const [enteredDoors, setEnteredDoors] = useState<Record<string, boolean>>({ qing: true });
  const [petJustGreeted, setPetJustGreeted] = useState(false);
  const [petAtDesk, setPetAtDesk] = useState(false);

  const [selectedEntry, setSelectedEntry] = useState<MemoryEntry | null>(null);
  const [showNewMemory, setShowNewMemory] = useState(false);
  const [showCustomize, setShowCustomize] = useState(false);
  const [showCompanion, setShowCompanion] = useState(false);

  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(sites));
    } catch {
      // Ignore storage quota errors
    }
  }, [sites]);

  useEffect(() => {
    const applyHash = () => {
      const hash = window.location.hash.replace(/^#/, '');
      if (!hash) return;
      const params = new URLSearchParams(hash);
      const siteParam = params.get('site');
      const entryParam = params.get('entry');
      if (siteParam && sites.some((s) => s.id === siteParam)) {
        setCurrentSiteId(siteParam);
        setActiveSection('house');
        if (entryParam) {
          const targetSite = sites.find((s) => s.id === siteParam);
          const foundEntry = targetSite?.entries.find((e) => e.id === entryParam);
          if (foundEntry) {
            setEnteredDoors((prev) => ({ ...prev, [siteParam]: true }));
            setSelectedEntry(foundEntry);
          }
        }
      }
    };
    applyHash();
    window.addEventListener('hashchange', applyHash);
    return () => window.removeEventListener('hashchange', applyHash);
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => setToastMessage(null), 2800);
  };

  const currentSite = sites.find((s) => s.id === currentSiteId) ?? sites[0];
  const ownedSite = sites.find((s) => s.isOwnedByUser) ?? sites[0];
  const effectiveAccessMode: AccessMode = currentSite.isOwnedByUser ? accessMode : 'visitor';

  const updateSite = (siteId: string, updater: (prev: PersonalSite) => PersonalSite) => {
    setSites((prev) => prev.map((s) => (s.id === siteId ? updater(s) : s)));
  };

  const handleVisitSite = (siteId: string) => {
    setCurrentSiteId(siteId);
    setActiveSection('house');
    setSelectedEntry(null);
    setPetJustGreeted(false);
    setPetAtDesk(false);
    window.location.hash = `site=${siteId}`;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleKnockAndEnter = () => {
    updateSite(currentSite.id, (s) => ({ ...s, hitCount: s.hitCount + 1 }));
    setEnteredDoors((prev) => ({ ...prev, [currentSite.id]: true }));
    setPetJustGreeted(true);
    showToast(`${currentSite.companion.name} ran to welcome you at ${currentSite.ownerName}'s door.`);
  };

  const handleCreateEntry = (payload: {
    title: string;
    content: string;
    kind: EntryKind;
    livingPageId: string;
    newPageTitle?: string;
    visibility: Visibility;
    location?: string;
    imageDataUrl?: string;
    illustrationPreset?: MemoryEntry['illustrationPreset'];
    keepsake?: KeepsakeObject;
  }) => {
    const today = new Date().toISOString().slice(0, 10);
    const targetId = ownedSite.id;

    updateSite(targetId, (site) => {
      let pageId = payload.livingPageId;
      let nextPages = site.livingPages;

      if (pageId === 'new' && payload.newPageTitle) {
        pageId = `lp-${Date.now()}`;
        nextPages = [
          ...site.livingPages,
          {
            id: pageId,
            title: payload.newPageTitle,
            subtitle: 'A new Living Page growing with fresh memories.',
            startedAt: today,
            accentColor: '#2F6B4F',
          },
        ];
      }

      const publicCount = site.entries.length;
      const col = publicCount % 2;
      const row = Math.floor(publicCount / 2);

      const newEntry: MemoryEntry = {
        id: `e-${Date.now()}`,
        livingPageId: pageId,
        kind: payload.kind,
        title: payload.title,
        content: payload.content,
        date: today,
        location: payload.location,
        visibility: payload.visibility,
        imageDataUrl: payload.imageDataUrl,
        illustrationPreset: payload.illustrationPreset,
        keepsake: payload.keepsake,
        spatial: {
          x: col === 0 ? 4 : 34,
          y: 36 + row * 280,
          rotation: col === 0 ? -1 : 1,
          zIndex: 10 + site.entries.length,
        },
      };

      const species = PLANT_SPECIES[site.garden.plants.length % PLANT_SPECIES.length];
      const newPlant: GardenPlant = {
        id: `p-${Date.now()}`,
        name: payload.title.slice(0, 18),
        species,
        stage: 1,
        plantedDate: today,
        linkedEntryTitle: payload.title,
        waterings: 1,
      };

      return {
        ...site,
        livingPages: nextPages,
        entries: [newEntry, ...site.entries],
        garden: {
          ...site.garden,
          plants: [newPlant, ...site.garden.plants],
        },
        companion: {
          ...site.companion,
          currentAction: `curled beside your diary "${payload.title}"`,
        },
      };
    });

    setCurrentSiteId(targetId);
    setActiveSection('house');
    setPetAtDesk(true);
    setPetJustGreeted(false);
    showToast(
      payload.keepsake
        ? `Saved memory and placed "${payload.keepsake.label}" in your house.`
        : 'Saved memory to your Living Page.'
    );
  };

  const handleMoveKeepsake = (
    entryId: string,
    x: number,
    y: number,
    placement?: KeepsakePlacement
  ) => {
    updateSite(currentSite.id, (site) => ({
      ...site,
      entries: site.entries.map((entry) => {
        if (entry.id !== entryId || !entry.keepsake) return entry;
        return {
          ...entry,
          keepsake: {
            ...entry.keepsake,
            x,
            y,
            placement: placement ?? entry.keepsake.placement,
          },
        };
      }),
    }));
  };

  const handleWaterGarden = () => {
    updateSite(currentSite.id, (site) => {
      const nextPlants = site.garden.plants.map((plant, idx) => {
        if (idx === 0 || plant.waterings % 3 === 2) {
          const nextStage = Math.min(3, plant.stage + 1) as 1 | 2 | 3;
          return { ...plant, waterings: plant.waterings + 1, stage: nextStage };
        }
        return { ...plant, waterings: plant.waterings + 1 };
      });
      return {
        ...site,
        garden: {
          ...site.garden,
          waterCount: site.garden.waterCount + 1,
          plants: nextPlants,
        },
      };
    });
    showToast(`Watered ${currentSite.ownerName}'s Webgarden.`);
  };

  const handleSaveGreetingAudio = (
    audioDataUrl: string,
    durationSec: number,
    greetingText: string
  ) => {
    const today = new Date().toISOString().slice(0, 10);
    updateSite(currentSite.id, (site) => ({
      ...site,
      answeringMachine: {
        ...site.answeringMachine,
        audioDataUrl,
        durationSec,
        greetingText,
        recordedDate: today,
      },
    }));
    showToast('Saved voice greeting to your telephone tape.');
  };

  const handleLeaveTapeMessage = (sender: string, transcript: string) => {
    const today = new Date().toISOString().slice(0, 10);
    updateSite(currentSite.id, (site) => ({
      ...site,
      answeringMachine: {
        ...site.answeringMachine,
        messages: [
          {
            id: `vm-${Date.now()}`,
            sender,
            date: today,
            durationSec: Math.max(4, Math.round(transcript.length / 12)),
            transcript,
          },
          ...site.answeringMachine.messages,
        ],
      },
    }));
    showToast(`Left voice tape note for ${currentSite.ownerName}.`);
  };

  const handleSignGuestbook = (
    author: string,
    message: string,
    stamp: GuestbookEntry['stamp'],
    isTribute: boolean
  ) => {
    const today = new Date().toISOString().slice(0, 10);
    updateSite(currentSite.id, (site) => ({
      ...site,
      guestbook: [
        {
          id: `gb-${Date.now()}`,
          author,
          stamp,
          message,
          date: today,
          approved: true,
          isTribute,
        },
        ...site.guestbook,
      ],
    }));
    showToast('Signed the guestbook.');
  };

  const handleToggleGuestbookApproval = (entryId: string) => {
    updateSite(currentSite.id, (site) => ({
      ...site,
      guestbook: site.guestbook.map((g) =>
        g.id === entryId ? { ...g, approved: !g.approved } : g
      ),
    }));
  };

  const handleSelectEntryByTitle = (title: string) => {
    const found = currentSite.entries.find(
      (e) => e.title.toLowerCase() === title.toLowerCase()
    );
    if (found) {
      if (found.visibility === 'private' && effectiveAccessMode === 'visitor') return;
      setSelectedEntry(found);
    }
  };

  const handleCustomizeSave = (updates: {
    title: string;
    subtitle: string;
    handle: string;
    ownerName: string;
    companionName: string;
    companionSpecies: CompanionProfile['species'];
    preservationEnabled: boolean;
    preservationDedication: string;
  }) => {
    updateSite(currentSite.id, (site) => ({
      ...site,
      title: updates.title,
      subtitle: updates.subtitle,
      handle: updates.handle,
      ownerName: updates.ownerName,
      companion: {
        ...site.companion,
        name: updates.companionName,
        species: updates.companionSpecies,
      },
      preservation: {
        ...site.preservation,
        enabled: updates.preservationEnabled,
        dedication: updates.preservationDedication,
        preservedSince:
          updates.preservationEnabled && !site.preservation.preservedSince
            ? new Date().toISOString().slice(0, 10)
            : site.preservation.preservedSince,
      },
    }));
    showToast('Updated house & archive settings.');
  };

  const handleResetDemo = () => {
    localStorage.removeItem(STORAGE_KEY);
    setSites(INITIAL_SITES);
    setCurrentSiteId('qing');
    setAccessMode('owner');
    setActiveSection('house');
    setEnteredDoors({ qing: true });
    showToast('Restored initial neighborhood houses.');
  };

  const isHouseOrWebsite = activeSection === 'house' || activeSection === 'website';

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F4] text-[#1C1917] pb-20 md:pb-0">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-[#FAF8F4]/92 backdrop-blur-md border-b border-[#E5E0D8]">
        <div className="max-w-[1320px] mx-auto px-4 md:px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => handleVisitSite(ownedSite.id)}
            className="font-display text-lg font-semibold tracking-tight text-[#1C1917] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Little Internet
          </button>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#57534E]">
            <button
              type="button"
              onClick={() => setActiveSection('house')}
              className={`hover:text-[#1C1917] transition-colors whitespace-nowrap shrink-0 cursor-pointer pb-0.5 ${
                activeSection === 'house' ? 'text-[#1C1917] border-b border-[#1C1917]' : ''
              }`}
            >
              House
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('website')}
              className={`hover:text-[#1C1917] transition-colors whitespace-nowrap shrink-0 cursor-pointer pb-0.5 ${
                activeSection === 'website' ? 'text-[#1C1917] border-b border-[#1C1917]' : ''
              }`}
            >
              Website
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('neighborhood')}
              className={`hover:text-[#1C1917] transition-colors whitespace-nowrap shrink-0 cursor-pointer pb-0.5 ${
                activeSection === 'neighborhood' ? 'text-[#1C1917] border-b border-[#1C1917]' : ''
              }`}
            >
              Neighborhood
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('export')}
              className={`hover:text-[#1C1917] transition-colors whitespace-nowrap shrink-0 cursor-pointer pb-0.5 ${
                activeSection === 'export' ? 'text-[#1C1917] border-b border-[#1C1917]' : ''
              }`}
            >
              Take World
            </button>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setShowNewMemory(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg bg-[#2F6B4F] hover:bg-[#265840] text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Write Memory
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1320px] w-full mx-auto px-4 md:px-6 py-6 md:py-8 space-y-6">
        {isHouseOrWebsite && (
          <section className="rounded-2xl border border-[#E5E0D8] bg-[#FFFDF9] p-5 md:p-6">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
              <div className="space-y-1.5 max-w-2xl">
                <div className="flex flex-wrap items-center gap-2 text-xs font-mono-tabular text-[#57534E]">
                  <span>{currentSite.handle}</span>
                  <span aria-hidden="true">·</span>
                  <span>{currentSite.location}</span>
                  <span aria-hidden="true">·</span>
                  <span>Visitor #{String(currentSite.hitCount).padStart(6, '0')}</span>
                  {currentSite.preservation.enabled && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#8A6218]">Open Memory Archive</span>
                    </>
                  )}
                </div>

                <h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-[#1C1917] text-balance">
                  {currentSite.title}
                </h1>

                <p className="text-sm text-[#57534E] leading-relaxed">
                  {currentSite.subtitle}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                {!currentSite.isOwnedByUser && (
                  <button
                    type="button"
                    onClick={() => handleVisitSite(ownedSite.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg border border-[#D9D2C7] bg-white hover:bg-[#F3EFE7] text-xs font-medium text-[#1C1917] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Go Home
                  </button>
                )}

                {/* Unified View Switcher: House <-> Personal Website */}
                <div
                  className="flex items-center gap-1 p-1 rounded-lg bg-[#EFEAE0]"
                  role="group"
                  aria-label="Space or Website"
                >
                  <button
                    type="button"
                    onClick={() => setActiveSection('house')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      activeSection === 'house'
                        ? 'bg-white text-[#1C1917] shadow-xs'
                        : 'text-[#57534E] hover:text-[#1C1917]'
                    }`}
                  >
                    House
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveSection('website')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      activeSection === 'website'
                        ? 'bg-white text-[#1C1917] shadow-xs'
                        : 'text-[#57534E] hover:text-[#1C1917]'
                    }`}
                  >
                    Website
                  </button>
                </div>

                {currentSite.isOwnedByUser && (
                  <div
                    className="flex items-center gap-1 p-1 rounded-lg bg-[#EFEAE0]"
                    role="group"
                    aria-label="Access perspective"
                  >
                    <button
                      type="button"
                      onClick={() => setAccessMode('owner')}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        accessMode === 'owner'
                          ? 'bg-white text-[#1C1917] shadow-xs'
                          : 'text-[#57534E] hover:text-[#1C1917]'
                      }`}
                    >
                      Owner
                    </button>
                    <button
                      type="button"
                      onClick={() => setAccessMode('visitor')}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        accessMode === 'visitor'
                          ? 'bg-white text-[#1C1917] shadow-xs'
                          : 'text-[#57534E] hover:text-[#1C1917]'
                      }`}
                    >
                      Visitor Preview
                    </button>
                  </div>
                )}

                {currentSite.isOwnedByUser && effectiveAccessMode === 'owner' && (
                  <button
                    type="button"
                    onClick={() => setShowCustomize(true)}
                    aria-label="House settings"
                    className="p-2 min-h-[40px] min-w-[40px] rounded-lg border border-[#D9D2C7] bg-white hover:bg-[#F3EFE7] text-[#57534E] hover:text-[#1C1917] flex items-center justify-center cursor-pointer"
                  >
                    <Settings className="w-4 h-4" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setShowCompanion((prev) => !prev)}
                  className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] rounded-lg border border-[#D9D2C7] bg-white hover:bg-[#F3EFE7] text-xs font-medium text-[#1C1917] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <CompanionSvg species={currentSite.companion.species} className="w-5 h-5" />
                  {currentSite.companion.name}
                </button>
              </div>
            </div>
          </section>
        )}

        {activeSection === 'house' && (
          <>
            <MiniatureHouse
              site={currentSite}
              accessMode={effectiveAccessMode}
              doorOpen={Boolean(enteredDoors[currentSite.id])}
              petJustGreeted={petJustGreeted}
              petAtDesk={petAtDesk}
              onKnockAndEnter={handleKnockAndEnter}
              onUpdateCabin={(updates: Partial<CabinConfig>) =>
                updateSite(currentSite.id, (s) => ({
                  ...s,
                  cabin: { ...s.cabin, ...updates },
                }))
              }
              onSelectMemory={setSelectedEntry}
              onMoveKeepsake={handleMoveKeepsake}
              onOpenWriteDesk={() => setShowNewMemory(true)}
              onOpenWebsite={() => setActiveSection('website')}
              onOpenCompanion={() => setShowCompanion(true)}
              onSaveGreetingAudio={handleSaveGreetingAudio}
              onLeaveTapeMessage={handleLeaveTapeMessage}
            />

            <WebringStrip
              sites={sites}
              currentSite={currentSite}
              onNavigateSite={handleVisitSite}
              onOpenDirectory={() => setActiveSection('neighborhood')}
            />
          </>
        )}

        {activeSection === 'website' && (
          <>
            <PersonalWebsiteView
              site={currentSite}
              accessMode={effectiveAccessMode}
              onUpdateWebsite={(updates: Partial<WebsiteConfig>) =>
                updateSite(currentSite.id, (s) => ({
                  ...s,
                  website: { ...s.website, ...updates },
                }))
              }
              onSelectEntry={setSelectedEntry}
              onSignGuestbook={handleSignGuestbook}
              onToggleGuestbookApproval={handleToggleGuestbookApproval}
              onVisitNeighbor={handleVisitSite}
              onWaterGarden={handleWaterGarden}
              onSaveGreetingAudio={handleSaveGreetingAudio}
              onLeaveTapeMessage={handleLeaveTapeMessage}
              onOpenExport={() => setActiveSection('export')}
              onReturnToHouse={() => setActiveSection('house')}
            />

            <WebringStrip
              sites={sites}
              currentSite={currentSite}
              onNavigateSite={handleVisitSite}
              onOpenDirectory={() => setActiveSection('neighborhood')}
            />
          </>
        )}

        {activeSection === 'neighborhood' && (
          <NeighborhoodDirectory
            sites={sites}
            currentSiteId={currentSite.id}
            onVisitSite={handleVisitSite}
          />
        )}

        {activeSection === 'export' && (
          <div className="space-y-4">
            <ExportPanel site={currentSite} accessMode={effectiveAccessMode} />
            <div className="flex items-center justify-between px-2 text-xs text-[#57534E]">
              <span>
                Currently exporting: <strong className="text-[#1C1917]">{currentSite.title}</strong> ({currentSite.handle})
              </span>
              <button
                type="button"
                onClick={handleResetDemo}
                className="underline hover:text-[#1C1917] cursor-pointer"
              >
                Reset demo neighborhood
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="hidden md:block border-t border-[#E5E0D8] bg-[#FAF8F4]">
        <div className="max-w-[1320px] mx-auto px-6 py-5 flex items-center justify-between text-xs text-[#78716C]">
          <span>Little Internet · A house that remembers your life, and a corner of the web that stays yours.</span>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => setActiveSection('neighborhood')}
              className="hover:text-[#1C1917] cursor-pointer"
            >
              Neighborhood
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('export')}
              className="hover:text-[#1C1917] cursor-pointer"
            >
              Take Your World
            </button>
          </div>
        </div>
      </footer>

      {/* Mobile Thumb-Zone Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-[#FAF8F4]/95 backdrop-blur-md border-t border-[#E5E0D8] grid grid-cols-4 items-center"
      >
        <button
          type="button"
          onClick={() => setActiveSection('house')}
          className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
            activeSection === 'house' ? 'text-[#2F6B4F]' : 'text-[#57534E]'
          }`}
        >
          <Home className="w-5 h-5" />
          <span>House</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveSection('website')}
          className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
            activeSection === 'website' ? 'text-[#2F6B4F]' : 'text-[#57534E]'
          }`}
        >
          <Globe className="w-5 h-5" />
          <span>Website</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveSection('neighborhood')}
          className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
            activeSection === 'neighborhood' ? 'text-[#2F6B4F]' : 'text-[#57534E]'
          }`}
        >
          <Compass className="w-5 h-5" />
          <span>Roam</span>
        </button>
        <button
          type="button"
          onClick={() => setShowCompanion((prev) => !prev)}
          className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
            showCompanion ? 'text-[#2F6B4F]' : 'text-[#57534E]'
          }`}
        >
          <MessageCircle className="w-5 h-5" />
          <span>{currentSite.companion.name}</span>
        </button>
      </nav>

      {/* Memory Companion Drawer */}
      {showCompanion && (
        <div className="fixed bottom-20 md:bottom-6 right-4 md:right-6 z-40 w-[calc(100vw-2rem)] max-w-md shadow-xl rounded-2xl">
          <MemoryCompanionDrawer
            site={currentSite}
            accessMode={effectiveAccessMode}
            onSwitchAccessMode={setAccessMode}
            onSelectEntryTitle={handleSelectEntryByTitle}
            onClose={() => setShowCompanion(false)}
          />
        </div>
      )}

      {/* Modals */}
      {showNewMemory && (
        <NewMemoryModal
          site={ownedSite}
          onClose={() => setShowNewMemory(false)}
          onCreateEntry={handleCreateEntry}
        />
      )}

      {selectedEntry && (
        <EntryDetailModal
          entry={selectedEntry}
          pageTitle={
            currentSite.livingPages.find((p) => p.id === selectedEntry.livingPageId)?.title
          }
          canEdit={currentSite.isOwnedByUser && effectiveAccessMode === 'owner'}
          onClose={() => setSelectedEntry(null)}
          onToggleVisibility={(entryId) => {
            updateSite(currentSite.id, (s) => ({
              ...s,
              entries: s.entries.map((e) => {
                if (e.id !== entryId) return e;
                const nextVis = e.visibility === 'public' ? 'private' : 'public';
                return {
                  ...e,
                  visibility: nextVis,
                  keepsake: e.keepsake
                    ? {
                        ...e.keepsake,
                        placement:
                          nextVis === 'private'
                            ? 'private-drawer'
                            : e.keepsake.placement === 'private-drawer'
                            ? 'bookshelf'
                            : e.keepsake.placement,
                      }
                    : undefined,
                };
              }),
            }));
            setSelectedEntry((prev) =>
              prev
                ? {
                    ...prev,
                    visibility: prev.visibility === 'public' ? 'private' : 'public',
                  }
                : null
            );
          }}
          onMovePlacement={(entryId, placement) => {
            const coords =
              placement === 'desk'
                ? { x: 82, y: 60 }
                : placement === 'bookshelf'
                ? { x: 15, y: 49 }
                : placement === 'wall'
                ? { x: 35, y: 37 }
                : { x: 84, y: 74 };
            handleMoveKeepsake(entryId, coords.x, coords.y, placement);
            setSelectedEntry((prev) =>
              prev && prev.keepsake
                ? { ...prev, keepsake: { ...prev.keepsake, placement, ...coords } }
                : prev
            );
          }}
          onDelete={(entryId) => {
            updateSite(currentSite.id, (s) => ({
              ...s,
              entries: s.entries.filter((e) => e.id !== entryId),
            }));
            showToast('Removed memory and its keepsake object.');
          }}
        />
      )}

      {showCustomize && (
        <CustomizeSpaceModal
          site={ownedSite}
          onClose={() => setShowCustomize(false)}
          onSave={handleCustomizeSave}
        />
      )}

      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-[#1C1917] text-[#FAF8F4] text-xs font-medium shadow-lg flex items-center gap-2"
        >
          <Check className="w-3.5 h-3.5 text-[#7FC8A1]" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
