import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CloudRain,
  DoorOpen,
  Moon,
  Move,
  Plus,
  Sun,
  Trash2,
} from 'lucide-react';
import type {
  AccessMode,
  CabinConfig,
  CabinFurnitureItem,
  FloorTone,
  FurnitureKind,
  HouseStyle,
  KeepsakeKind,
  KeepsakePlacement,
  MemoryEntry,
  PersonalSite,
  RoomLighting,
  WallpaperTone,
} from '../types.ts';
import { AnsweringMachineCard } from './AnsweringMachineCard.tsx';
import { ThreeDRoomViewport } from './ThreeDRoomViewport.tsx';

interface MiniatureHouseProps {
  site: PersonalSite;
  accessMode: AccessMode;
  doorOpen: boolean;
  petJustGreeted: boolean;
  petAtDesk: boolean;
  onKnockAndEnter: () => void;
  onUpdateCabin: (updates: Partial<CabinConfig>) => void;
  onSelectMemory: (entry: MemoryEntry) => void;
  onMoveKeepsake: (entryId: string, x: number, y: number, placement?: KeepsakePlacement) => void;
  onOpenWriteDesk: () => void;
  onOpenWebsite: () => void;
  onOpenCompanion: () => void;
  onSaveGreetingAudio: (audioDataUrl: string, durationSec: number, greetingText: string) => void;
  onLeaveTapeMessage: (sender: string, transcript: string) => void;
}

const HOUSE_OPTIONS: { id: HouseStyle; label: string }[] = [
  { id: 'loft', label: 'Sunlit Loft' },
  { id: 'cabin', label: 'Forest Cabin' },
  { id: 'villa', label: 'Seaside Villa' },
  { id: 'courtyard', label: 'Kyoto Courtyard' },
];

const WALLPAPER_OPTIONS: { id: WallpaperTone; label: string; color: string }[] = [
  { id: 'warm-linen', label: 'Warm Linen', color: '#F2ECE1' },
  { id: 'sage-plaster', label: 'Sage Plaster', color: '#E3EBE2' },
  { id: 'blush-paper', label: 'Blush Paper', color: '#F5E7E9' },
  { id: 'midnight-ink', label: 'Midnight Study', color: '#2B2F3A' },
];

const FLOOR_OPTIONS: { id: FloorTone; label: string; color: string }[] = [
  { id: 'honey-oak', label: 'Honey Oak', color: '#D9C3A5' },
  { id: 'cedar-plank', label: 'Cedar Plank', color: '#BA936B' },
  { id: 'stone-tile', label: 'Travertine Tile', color: '#DCD7CE' },
  { id: 'tatami-mat', label: 'Tatami Mat', color: '#C9C4A4' },
];

const LIGHTING_OPTIONS: { id: RoomLighting; label: string; icon: React.ReactNode }[] = [
  { id: 'morning-sun', label: 'Morning Sun', icon: <Sun className="w-3.5 h-3.5" /> },
  { id: 'rainy-afternoon', label: 'Rainy Window', icon: <CloudRain className="w-3.5 h-3.5" /> },
  { id: 'night-lamp', label: 'Night Lamp', icon: <Moon className="w-3.5 h-3.5" /> },
];

const FURNITURE_CATALOG: { kind: FurnitureKind; label: string }[] = [
  { kind: 'bookshelf', label: 'Oak Bookshelf' },
  { kind: 'corkboard', label: 'Wall Board' },
  { kind: 'writing-desk', label: 'Diary Desk' },
  { kind: 'retro-pc', label: 'Personal Web Terminal' },
  { kind: 'sofa', label: 'Window Sofa' },
  { kind: 'tea-table', label: 'Tea Table' },
  { kind: 'lamp', label: 'Reading Lamp' },
  { kind: 'fireplace', label: 'Warm Hearth' },
  { kind: 'monstera', label: 'Potted Monstera' },
  { kind: 'vinyl-desk', label: 'Vinyl & Tape Desk' },
  { kind: 'piano', label: 'Upright Piano' },
  { kind: 'telescope', label: 'Telescope' },
];

export const KeepsakeSvg: React.FC<{ kind: KeepsakeKind; className?: string }> = ({
  kind,
  className = 'w-9 h-9',
}) => {
  switch (kind) {
    case 'seashell':
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
          <path d="M8 26 Q20 6 32 26 Q26 32 20 32 Q14 32 8 26 Z" fill="#F6E5D4" stroke="#B58463" strokeWidth="1.8" />
          <line x1="20" y1="12" x2="20" y2="31" stroke="#C89B7B" strokeWidth="1.2" />
          <line x1="14" y1="16" x2="18" y2="31" stroke="#C89B7B" strokeWidth="1.2" />
          <line x1="26" y1="16" x2="22" y2="31" stroke="#C89B7B" strokeWidth="1.2" />
        </svg>
      );
    case 'postcard':
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
          <rect x="5" y="9" width="30" height="22" rx="2" fill="#FFFDF8" stroke="#8C7B6B" strokeWidth="1.8" />
          <rect x="8" y="12" width="13" height="16" fill="#C25934" opacity="0.85" />
          <rect x="24" y="12" width="7" height="7" fill="#2F6B4F" opacity="0.7" />
          <line x1="24" y1="23" x2="31" y2="23" stroke="#9C8F82" strokeWidth="1.5" />
          <line x1="24" y1="26" x2="31" y2="26" stroke="#9C8F82" strokeWidth="1.5" />
        </svg>
      );
    case 'teacup':
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
          <ellipse cx="20" cy="30" rx="11" ry="4" fill="#D5CBBF" />
          <rect x="11" y="16" width="18" height="14" rx="5" fill="#FFFDF9" stroke="#8C7B6B" strokeWidth="1.6" />
          <ellipse cx="20" cy="17" rx="7" ry="2.5" fill="#5D8A66" />
          <path d="M17 11 Q15 7 18 5 M23 11 Q25 7 22 5" stroke="#9C8F82" strokeWidth="1.4" fill="none" strokeLinecap="round" />
        </svg>
      );
    case 'film-roll':
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
          <rect x="10" y="11" width="16" height="20" rx="2" fill="#2D2926" stroke="#1C1917" strokeWidth="1.5" />
          <rect x="10" y="15" width="16" height="10" fill="#2F6B4F" />
          <rect x="15" y="7" width="6" height="4" fill="#A89F94" />
          <path d="M26 16 H33 V27 H26" fill="#6D543E" />
        </svg>
      );
    case 'pressed-leaf':
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
          <path d="M10 29 Q14 10 31 9 Q28 27 10 29 Z" fill="#6D9B6E" stroke="#3E6B42" strokeWidth="1.6" />
          <path d="M8 31 L27 13" stroke="#3E6B42" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case 'pocket-book':
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
          <rect x="10" y="8" width="20" height="24" rx="2" fill="#C25934" stroke="#7A341B" strokeWidth="1.6" />
          <rect x="10" y="8" width="5" height="24" fill="#9E4222" />
          <rect x="18" y="13" width="8" height="5" rx="1" fill="#FAF8F4" />
        </svg>
      );
    case 'vinyl':
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
          <circle cx="20" cy="20" r="13" fill="#262321" stroke="#141210" strokeWidth="1.5" />
          <circle cx="20" cy="20" r="5" fill="#D9A441" />
          <circle cx="20" cy="20" r="1.6" fill="#FAF8F4" />
        </svg>
      );
    case 'snowglobe':
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
          <circle cx="20" cy="18" r="11" fill="#DCEAF2" stroke="#7892A8" strokeWidth="1.6" />
          <polygon points="15,24 20,14 25,24" fill="#2F6B4F" />
          <rect x="12" y="27" width="16" height="6" rx="2" fill="#7D5A40" />
          <circle cx="17" cy="14" r="1.2" fill="#FFF" />
          <circle cx="23" cy="17" r="1.2" fill="#FFF" />
        </svg>
      );
  }
};

export const MiniatureHouse: React.FC<MiniatureHouseProps> = ({
  site,
  accessMode,
  doorOpen,
  petJustGreeted,
  petAtDesk,
  onKnockAndEnter,
  onUpdateCabin,
  onSelectMemory,
  onMoveKeepsake,
  onOpenWriteDesk,
  onOpenWebsite,
  onOpenCompanion,
  onSaveGreetingAudio,
  onLeaveTapeMessage,
}) => {
  const canEdit = site.isOwnedByUser && accessMode === 'owner';
  const [decorateMode, setDecorateMode] = useState(false);
  const [showPhoneModal, setShowPhoneModal] = useState(false);
  const [showPrivateDrawer, setShowPrivateDrawer] = useState(false);
  const [selectedTarget, setSelectedTarget] = useState<
    { type: 'furniture'; id: string } | { type: 'keepsake'; id: string } | null
  >(null);

  const isDecorating = canEdit && decorateMode;

  // Filter keepsakes strictly by Owner vs Visitor visibility
  const visibleKeepsakeEntries = site.entries.filter((entry) => {
    if (!entry.keepsake) return false;
    if (entry.keepsake.placement === 'private-drawer') return false;
    return entry.visibility === 'public' || canEdit;
  });

  const privateDrawerEntries = canEdit
    ? site.entries.filter(
        (entry) =>
          entry.visibility === 'private' || entry.keepsake?.placement === 'private-drawer'
      )
    : [];

  // 04 · 朋友来访：Front Door Threshold before entering a neighbor's house
  if (!site.isOwnedByUser && !doorOpen) {
    const publicCount = site.entries.filter((e) => e.visibility === 'public').length;
    return (
      <div className="rounded-2xl border border-[#E5E0D8] bg-[#FFFDF9] p-8 md:p-14 flex flex-col items-center text-center space-y-6">
        <div className="w-24 h-32 rounded-t-full rounded-b-lg border-4 border-[#6D4A30] bg-[#8B6244] relative flex flex-col items-center justify-center shadow-md">
          <div className="w-12 h-8 rounded bg-[#CFE2EC] border-2 border-[#5A3E29] mb-4" />
          <div className="w-2.5 h-2.5 rounded-full bg-[#E6C068] self-end mr-3" />
        </div>

        <div className="max-w-md space-y-2">
          <div className="text-xs font-mono-tabular text-[#57534E]">
            {site.handle} · {site.location}
          </div>
          <h2 className="text-2xl md:text-3xl font-semibold tracking-tight text-[#1C1917]">
            {site.title}
          </h2>
          <p className="text-sm text-[#57534E] leading-relaxed">
            {site.subtitle}
          </p>
          <p className="text-xs text-[#78716C] pt-1">
            {publicCount} public keepsakes inside · Voice greeting waiting on the telephone
          </p>
        </div>

        <button
          type="button"
          onClick={onKnockAndEnter}
          className="inline-flex items-center gap-2 px-6 py-3 min-h-[48px] rounded-xl bg-[#2F6B4F] hover:bg-[#265840] text-white text-sm font-medium transition-colors cursor-pointer shadow-xs"
        >
          <DoorOpen className="w-4 h-4" />
          Knock &amp; Enter
        </button>
      </div>
    );
  }

  const moveFurniturePct = (furnitureId: string, nextX: number, nextY: number) => {
    onUpdateCabin({
      items: site.cabin.items.map((it) =>
        it.id === furnitureId ? { ...it, x: nextX, y: nextY } : it
      ),
    });
  };

  const nudgeSelected = (dx: number, dy: number) => {
    if (!selectedTarget) return;
    if (selectedTarget.type === 'furniture') {
      const target = site.cabin.items.find((it) => it.id === selectedTarget.id);
      if (target) {
        moveFurniturePct(
          target.id,
          Math.max(7, Math.min(92, target.x + dx)),
          Math.max(30, Math.min(86, target.y + dy))
        );
      }
    } else {
      const entry = site.entries.find((e) => e.id === selectedTarget.id);
      if (entry?.keepsake) {
        onMoveKeepsake(
          entry.id,
          Math.max(7, Math.min(92, entry.keepsake.x + dx)),
          Math.max(30, Math.min(86, entry.keepsake.y + dy))
        );
      }
    }
  };

  const addFurniture = (kind: FurnitureKind, label: string) => {
    const item: CabinFurnitureItem = {
      id: `ci-${Date.now()}`,
      kind,
      label,
      x: 24 + ((site.cabin.items.length * 11) % 52),
      y: kind === 'corkboard' ? 38 : 66,
    };
    onUpdateCabin({ items: [...site.cabin.items, item] });
    setSelectedTarget({ type: 'furniture', id: item.id });
  };

  const selectedEntryForEdit =
    selectedTarget?.type === 'keepsake'
      ? site.entries.find((e) => e.id === selectedTarget.id)
      : null;

  const selectedFurnitureForEdit =
    selectedTarget?.type === 'furniture'
      ? site.cabin.items.find((i) => i.id === selectedTarget.id)
      : null;

  return (
    <div className="space-y-4">
      {/* Room Control Bar */}
      <div className="rounded-xl border border-[#E5E0D8] bg-[#FFFDF9] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-[#57534E]">
          {isDecorating
            ? 'Click any 3D furniture or keepsake to select, then tap the floor or use arrows to move it.'
            : canEdit
            ? 'Orbit 360°, zoom into details, click your Diary Desk to write, CRT Computer for your website, or any keepsake.'
            : `Inside ${site.ownerName}'s 3D house · Orbit 360°, zoom in, and click keepsakes, the telephone, or the computer.`}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Quick lighting switcher */}
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#EFEAE0]">
            {LIGHTING_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => canEdit && onUpdateCabin({ lighting: opt.id })}
                disabled={!canEdit}
                title={opt.label}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  site.cabin.lighting === opt.id
                    ? 'bg-white text-[#1C1917] shadow-xs'
                    : 'text-[#57534E]'
                } ${canEdit ? 'cursor-pointer hover:text-[#1C1917]' : 'cursor-default'}`}
              >
                {opt.icon}
                <span className="hidden sm:inline">{opt.label}</span>
              </button>
            ))}
          </div>

          {canEdit && (
            <button
              type="button"
              onClick={() => {
                setDecorateMode((prev) => !prev);
                setSelectedTarget(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isDecorating
                  ? 'bg-[#C25934] text-white hover:bg-[#A64827]'
                  : 'bg-[#2F6B4F] text-white hover:bg-[#265840]'
              }`}
            >
              <Move className="w-3.5 h-3.5" />
              {isDecorating ? 'Done Decorating' : 'Decorate Room'}
            </button>
          )}
        </div>
      </div>

      {/* Decoration Studio Controls (Architecture, Wallpaper, Floor) */}
      {isDecorating && (
        <div className="rounded-xl border border-[#E5E0D8] bg-[#FFFDF9] p-4 grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <div className="text-xs font-semibold text-[#1C1917] mb-2">Architecture</div>
            <div className="grid grid-cols-2 gap-1.5">
              {HOUSE_OPTIONS.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => onUpdateCabin({ houseStyle: h.id })}
                  className={`px-2.5 py-2 text-xs rounded-lg border text-left cursor-pointer ${
                    site.cabin.houseStyle === h.id
                      ? 'border-[#2F6B4F] bg-[#F4F8F5] font-semibold'
                      : 'border-[#E5E0D8] bg-[#FAF8F4]'
                  }`}
                >
                  {h.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="text-xs font-semibold text-[#1C1917] mb-2">Wallpaper</div>
            <div className="grid grid-cols-2 gap-1.5">
              {WALLPAPER_OPTIONS.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => onUpdateCabin({ wallpaper: w.id })}
                  className={`flex items-center gap-2 px-2.5 py-2 text-xs rounded-lg border text-left cursor-pointer ${
                    site.cabin.wallpaper === w.id
                      ? 'border-[#2F6B4F] bg-[#F4F8F5] font-semibold'
                      : 'border-[#E5E0D8] bg-[#FAF8F4]'
                  }`}
                >
                  <span
                    className="w-3.5 h-3.5 rounded-full border border-black/15 shrink-0"
                    style={{ backgroundColor: w.color }}
                  />
                  <span className="truncate">{w.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="text-xs font-semibold text-[#1C1917] mb-2">Floor Material</div>
            <div className="grid grid-cols-2 gap-1.5">
              {FLOOR_OPTIONS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => onUpdateCabin({ floor: f.id })}
                  className={`flex items-center gap-2 px-2.5 py-2 text-xs rounded-lg border text-left cursor-pointer ${
                    site.cabin.floor === f.id
                      ? 'border-[#2F6B4F] bg-[#F4F8F5] font-semibold'
                      : 'border-[#E5E0D8] bg-[#FAF8F4]'
                  }`}
                >
                  <span
                    className="w-3.5 h-3.5 rounded-full border border-black/15 shrink-0"
                    style={{ backgroundColor: f.color }}
                  />
                  <span className="truncate">{f.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* THE 3D MINIATURE HOUSE STAGE */}
      <ThreeDRoomViewport
        site={site}
        canEdit={canEdit}
        isDecorating={isDecorating}
        petJustGreeted={petJustGreeted}
        petAtDesk={petAtDesk}
        visibleKeepsakeEntries={visibleKeepsakeEntries}
        privateDrawerCount={privateDrawerEntries.length}
        selectedTarget={selectedTarget}
        onSelectDecorTarget={setSelectedTarget}
        onMoveFurniturePct={moveFurniturePct}
        onMoveKeepsake={onMoveKeepsake}
        onSelectMemory={onSelectMemory}
        onOpenWriteDesk={onOpenWriteDesk}
        onOpenWebsite={onOpenWebsite}
        onOpenCompanion={onOpenCompanion}
        onOpenTelephone={() => setShowPhoneModal(true)}
        onOpenPrivateDrawer={() => setShowPrivateDrawer(true)}
        onToggleLamp={() =>
          onUpdateCabin({
            lighting: site.cabin.lighting === 'night-lamp' ? 'morning-sun' : 'night-lamp',
          })
        }
      />

      {/* Selected Item Mobile/Desktop Nudge & Placement Controls */}
      {isDecorating && selectedTarget && (
        <div className="rounded-xl border border-[#E5E0D8] bg-[#FFFDF9] p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm font-semibold text-[#1C1917]">
              {selectedFurnitureForEdit
                ? `Furniture: ${selectedFurnitureForEdit.label}`
                : selectedEntryForEdit
                ? `Keepsake: ${selectedEntryForEdit.keepsake?.label}`
                : 'Selected Item'}
            </span>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => nudgeSelected(-4, 0)}
                aria-label="Move left"
                className="p-2 rounded-lg border border-[#D9D2C7] bg-white hover:bg-[#F3EFE7] cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => nudgeSelected(0, -4)}
                aria-label="Move up"
                className="p-2 rounded-lg border border-[#D9D2C7] bg-white hover:bg-[#F3EFE7] cursor-pointer"
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => nudgeSelected(0, 4)}
                aria-label="Move down"
                className="p-2 rounded-lg border border-[#D9D2C7] bg-white hover:bg-[#F3EFE7] cursor-pointer"
              >
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => nudgeSelected(4, 0)}
                aria-label="Move right"
                className="p-2 rounded-lg border border-[#D9D2C7] bg-white hover:bg-[#F3EFE7] cursor-pointer"
              >
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {selectedEntryForEdit?.keepsake && (
              <select
                value={selectedEntryForEdit.keepsake.placement}
                onChange={(e) =>
                  onMoveKeepsake(
                    selectedEntryForEdit.id,
                    selectedEntryForEdit.keepsake!.x,
                    selectedEntryForEdit.keepsake!.y,
                    e.target.value as KeepsakePlacement
                  )
                }
                aria-label="Move keepsake location"
                className="px-3 py-1.5 text-xs rounded-lg border border-[#D9D2C7] bg-white"
              >
                <option value="desk">Place on Desk</option>
                <option value="bookshelf">Place on Bookshelf</option>
                <option value="wall">Pin to Wall</option>
                <option value="private-drawer">Keep in Private Drawer</option>
              </select>
            )}
          </div>

          {selectedFurnitureForEdit && (
            <button
              type="button"
              onClick={() => {
                onUpdateCabin({
                  items: site.cabin.items.filter((i) => i.id !== selectedFurnitureForEdit.id),
                });
                setSelectedTarget(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg text-[#C25934] hover:bg-[#C25934]/10 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Put Away
            </button>
          )}
        </div>
      )}

      {/* Furniture Catalog (Decorate Mode) */}
      {isDecorating && (
        <div className="rounded-xl border border-[#E5E0D8] bg-[#FFFDF9] p-4 space-y-3">
          <div className="text-xs font-semibold text-[#1C1917]">
            Add Furniture to Room (or write a memory to place a new keepsake)
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2">
            {FURNITURE_CATALOG.map((item) => (
              <button
                key={item.kind}
                type="button"
                onClick={() => addFurniture(item.kind, item.label)}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-[#E5E0D8] bg-[#FAF8F4] hover:bg-[#F3EFE7] text-xs font-medium text-[#1C1917] cursor-pointer"
              >
                <span className="truncate">{item.label}</span>
                <Plus className="w-3.5 h-3.5 text-[#2F6B4F] shrink-0" />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Vintage Telephone / Answering Machine Modal */}
      {showPhoneModal && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md space-y-3">
            <AnsweringMachineCard
              machine={site.answeringMachine}
              ownerName={site.ownerName}
              canEdit={canEdit}
              accessMode={accessMode}
              onSaveGreetingAudio={onSaveGreetingAudio}
              onLeaveTapeMessage={onLeaveTapeMessage}
            />
            <button
              type="button"
              onClick={() => setShowPhoneModal(false)}
              className="w-full py-2.5 rounded-xl bg-[#FFFDF9] border border-[#E5E0D8] text-xs font-medium text-[#1C1917] cursor-pointer"
            >
              Put Receiver Down
            </button>
          </div>
        </div>
      )}

      {/* Private Drawer Modal (Owner Only) */}
      {showPrivateDrawer && canEdit && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-2xl bg-[#FAF8F4] border border-[#E5E0D8] shadow-xl p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E0D8]">
              <div>
                <h3 className="text-lg font-semibold text-[#1C1917]">Private Desk Drawer</h3>
                <p className="text-xs text-[#57534E]">
                  These memories and keepsakes never appear to visitors or on your public website.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPrivateDrawer(false)}
                className="px-3 py-1.5 text-xs rounded-lg border border-[#D9D2C7] bg-white cursor-pointer"
              >
                Close Drawer
              </button>
            </div>

            {privateDrawerEntries.length === 0 ? (
              <p className="text-sm text-[#57534E] py-4">Your private drawer is empty.</p>
            ) : (
              <div className="space-y-2.5 max-h-80 overflow-y-auto">
                {privateDrawerEntries.map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => {
                      setShowPrivateDrawer(false);
                      onSelectMemory(entry);
                    }}
                    className="w-full text-left p-3.5 rounded-xl border border-[#E5E0D8] bg-[#FFFDF9] hover:bg-[#F3EFE7] flex items-center gap-3 cursor-pointer"
                  >
                    {entry.keepsake && (
                      <KeepsakeSvg kind={entry.keepsake.kind} className="w-8 h-8 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-mono-tabular text-[#57534E]">
                        {entry.date} · {entry.keepsake?.label ?? 'Private note'}
                      </div>
                      <div className="text-sm font-semibold text-[#1C1917] truncate">
                        {entry.title}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
