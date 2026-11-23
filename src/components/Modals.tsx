import React, { useState } from 'react';
import { Check, Copy, Download, Flame, ImagePlus, Lock, Trash2, X } from 'lucide-react';
import type {
  AccessMode,
  CompanionProfile,
  EntryKind,
  KeepsakeKind,
  KeepsakeObject,
  KeepsakePlacement,
  MemoryEntry,
  PersonalSite,
  Visibility,
} from '../types.ts';
import { PolaroidIllustration } from './ArtworkSvg.tsx';
import { KeepsakeSvg } from './MiniatureHouse.tsx';
import { downloadTextFile, generateRssXml, generateStaticHtmlSite } from '../utils/exporters.ts';

/* 1. Immersive Writing Desk & Keepsake Materializer Modal */
interface NewMemoryModalProps {
  site: PersonalSite;
  onClose: () => void;
  onCreateEntry: (payload: {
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
  }) => void;
}

const PRESET_IMAGES: { id: NonNullable<MemoryEntry['illustrationPreset']>; label: string }[] = [
  { id: 'kyoto-torii', label: 'Kyoto Gate' },
  { id: 'seaside-walk', label: 'Seaside Tram' },
  { id: 'rainy-window', label: 'Rainy Window' },
  { id: 'desk-tea', label: 'Tea & Journal' },
  { id: 'film-camera', label: '35mm Camera' },
  { id: 'book-stack', label: 'Book Stack' },
];

const KEEPSAKE_OPTIONS: { kind: KeepsakeKind; label: string }[] = [
  { kind: 'seashell', label: 'Seashell' },
  { kind: 'postcard', label: 'Postcard' },
  { kind: 'teacup', label: 'Teacup' },
  { kind: 'film-roll', label: '35mm Film' },
  { kind: 'pressed-leaf', label: 'Pressed Leaf' },
  { kind: 'pocket-book', label: 'Pocket Book' },
  { kind: 'vinyl', label: 'Vinyl LP' },
  { kind: 'snowglobe', label: 'Snowglobe' },
];

const PLACEMENT_COORDS: Record<KeepsakePlacement, { x: number; y: number }> = {
  desk: { x: 82, y: 60 },
  bookshelf: { x: 15, y: 49 },
  wall: { x: 35, y: 37 },
  'private-drawer': { x: 84, y: 74 },
};

export const NewMemoryModal: React.FC<NewMemoryModalProps> = ({
  site,
  onClose,
  onCreateEntry,
}) => {
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [kind, setKind] = useState<EntryKind>('diary');
  const [livingPageId, setLivingPageId] = useState(site.livingPages[0]?.id ?? 'new');
  const [newPageTitle, setNewPageTitle] = useState('');
  const [visibility, setVisibility] = useState<Visibility>('public');
  const [location, setLocation] = useState('');
  const [imageDataUrl, setImageDataUrl] = useState<string | undefined>(undefined);
  const [illustrationPreset, setIllustrationPreset] = useState<
    MemoryEntry['illustrationPreset'] | undefined
  >('desk-tea');

  // Optional consent-driven Memory -> Keepsake Object generation
  const [createKeepsake, setCreateKeepsake] = useState(true);
  const [keepsakeKind, setKeepsakeKind] = useState<KeepsakeKind>('seashell');
  const [keepsakeLabel, setKeepsakeLabel] = useState('');
  const [keepsakePlacement, setKeepsakePlacement] = useState<KeepsakePlacement>('bookshelf');

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        setImageDataUrl(reader.result);
        setIllustrationPreset(undefined);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;

    const finalPlacement: KeepsakePlacement =
      visibility === 'private' ? 'private-drawer' : keepsakePlacement;
    const baseCoords = PLACEMENT_COORDS[finalPlacement];
    const jitter = (site.entries.length % 4) * 2.5;

    const keepsake: KeepsakeObject | undefined = createKeepsake
      ? {
          kind: keepsakeKind,
          label: keepsakeLabel.trim() || title.trim().slice(0, 22),
          placement: finalPlacement,
          x: Math.min(88, baseCoords.x + jitter),
          y: baseCoords.y,
        }
      : undefined;

    onCreateEntry({
      title: title.trim(),
      content: content.trim(),
      kind,
      livingPageId,
      newPageTitle: livingPageId === 'new' ? newPageTitle.trim() : undefined,
      visibility,
      location: location.trim() || undefined,
      imageDataUrl,
      illustrationPreset,
      keepsake,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Write a new memory"
    >
      <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl bg-[#FAF8F4] border border-[#E5E0D8] shadow-xl p-6 space-y-5">
        <div className="flex items-center justify-between gap-4 pb-3 border-b border-[#E5E0D8]">
          <div>
            <h2 className="text-xl font-semibold text-[#1C1917]">Diary Desk</h2>
            <p className="text-xs text-[#57534E]">
              Write freely. One memory updates your journal, website, and optional room keepsake together.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 rounded-lg text-[#57534E] hover:bg-black/5 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#57534E] mb-1">Entry Type</label>
              <select
                value={kind}
                onChange={(e) => setKind(e.target.value as EntryKind)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#D9D2C7] bg-white"
              >
                <option value="diary">Diary Entry</option>
                <option value="photo">Photo Polaroid</option>
                <option value="postcard">Travel Postcard</option>
                <option value="note">Quick Desk Note</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#57534E] mb-1">Privacy</label>
              <select
                value={visibility}
                onChange={(e) => {
                  const v = e.target.value as Visibility;
                  setVisibility(v);
                  if (v === 'private') setKeepsakePlacement('private-drawer');
                }}
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#D9D2C7] bg-white"
              >
                <option value="public">Public (Room + Personal Website)</option>
                <option value="private">Private (Private Drawer + Companion)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#57534E] mb-1">
                Living Page
              </label>
              <select
                value={livingPageId}
                onChange={(e) => setLivingPageId(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#D9D2C7] bg-white"
              >
                {site.livingPages.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
                <option value="new">+ Start a new Living Page</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#57534E] mb-1">
                Location (Optional)
              </label>
              <input
                type="text"
                placeholder="e.g. Kamakura Coast, Home Desk"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#D9D2C7] bg-white"
              />
            </div>
          </div>

          {livingPageId === 'new' && (
            <div>
              <label className="block text-xs font-medium text-[#57534E] mb-1">
                New Living Page Title
              </label>
              <input
                type="text"
                placeholder="e.g. Cities I Have Visited"
                value={newPageTitle}
                onChange={(e) => setNewPageTitle(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#D9D2C7] bg-white"
                required
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#57534E] mb-1">Title</label>
            <input
              type="text"
              placeholder="Give this memory a title..."
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-[#D9D2C7] bg-white"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#57534E] mb-1">Story</label>
            <textarea
              rows={4}
              placeholder="Write for your future self..."
              value={content}
              onChange={(e) => setContent(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-[#D9D2C7] bg-white"
              required
            />
          </div>

          {/* Keepsake Object Materialization (Consent-First) */}
          <div className="rounded-xl border border-[#E5E0D8] bg-[#FFFDF9] p-4 space-y-3">
            <label className="flex items-center gap-2 text-xs font-semibold text-[#1C1917] cursor-pointer">
              <input
                type="checkbox"
                checked={createKeepsake}
                onChange={(e) => setCreateKeepsake(e.target.checked)}
                className="rounded border-[#D9D2C7] text-[#2F6B4F]"
              />
              Leave a keepsake object for this memory in your room
            </label>

            {createKeepsake && (
              <div className="space-y-3 pt-1">
                <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
                  {KEEPSAKE_OPTIONS.map((opt) => (
                    <button
                      key={opt.kind}
                      type="button"
                      onClick={() => setKeepsakeKind(opt.kind)}
                      title={opt.label}
                      className={`p-1.5 rounded-lg border flex flex-col items-center gap-0.5 cursor-pointer ${
                        keepsakeKind === opt.kind
                          ? 'border-[#2F6B4F] bg-[#F4F8F5]'
                          : 'border-[#E5E0D8] bg-[#FAF8F4]'
                      }`}
                    >
                      <KeepsakeSvg kind={opt.kind} className="w-7 h-7" />
                      <span className="text-[9px] text-[#57534E] truncate w-full text-center">
                        {opt.label}
                      </span>
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    placeholder="Keepsake label (e.g. Beach Shell)"
                    value={keepsakeLabel}
                    onChange={(e) => setKeepsakeLabel(e.target.value)}
                    className="px-3 py-1.5 text-xs rounded-lg border border-[#D9D2C7] bg-white"
                  />
                  <select
                    value={visibility === 'private' ? 'private-drawer' : keepsakePlacement}
                    onChange={(e) => setKeepsakePlacement(e.target.value as KeepsakePlacement)}
                    disabled={visibility === 'private'}
                    aria-label="Choose placement in house"
                    className="px-3 py-1.5 text-xs rounded-lg border border-[#D9D2C7] bg-white disabled:opacity-65"
                  >
                    <option value="bookshelf">Place on Bookshelf</option>
                    <option value="desk">Place on Desk</option>
                    <option value="wall">Pin on Wall</option>
                    <option value="private-drawer">Keep in Private Drawer</option>
                  </select>
                </div>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-[#57534E]">
                Photo / Sketch (Optional)
              </label>
              <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2F6B4F] hover:underline cursor-pointer">
                <ImagePlus className="w-3.5 h-3.5" />
                Upload Photo
                <input type="file" accept="image/*" onChange={handleFileUpload} className="hidden" />
              </label>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setImageDataUrl(undefined);
                  setIllustrationPreset(undefined);
                }}
                className={`px-2.5 py-1 text-xs rounded-lg border cursor-pointer ${
                  !imageDataUrl && !illustrationPreset
                    ? 'border-[#2F6B4F] bg-[#F4F8F5] text-[#1C1917]'
                    : 'border-[#D9D2C7] bg-white text-[#57534E]'
                }`}
              >
                Text Only
              </button>
              {PRESET_IMAGES.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setImageDataUrl(undefined);
                    setIllustrationPreset(p.id);
                  }}
                  className={`px-2.5 py-1 text-xs rounded-lg border cursor-pointer ${
                    illustrationPreset === p.id
                      ? 'border-[#2F6B4F] bg-[#F4F8F5] text-[#1C1917]'
                      : 'border-[#D9D2C7] bg-white text-[#57534E]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm rounded-lg border border-[#D9D2C7] bg-white text-[#57534E] hover:text-[#1C1917] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium rounded-lg bg-[#2F6B4F] text-white hover:bg-[#265840] cursor-pointer"
            >
              Save Memory
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* 2. Unified Memory Entry & Keepsake Reader Modal */
interface EntryDetailModalProps {
  entry: MemoryEntry;
  pageTitle?: string;
  canEdit: boolean;
  onClose: () => void;
  onToggleVisibility: (entryId: string) => void;
  onMovePlacement: (entryId: string, placement: KeepsakePlacement) => void;
  onDelete: (entryId: string) => void;
}

export const EntryDetailModal: React.FC<EntryDetailModalProps> = ({
  entry,
  pageTitle,
  canEdit,
  onClose,
  onToggleVisibility,
  onMovePlacement,
  onDelete,
}) => {
  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-[#FFFDF9] border border-[#E5E0D8] shadow-xl p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="text-xs font-mono-tabular text-[#57534E]">
            {entry.date} · {pageTitle ?? entry.kind}
            {entry.location ? ` · ${entry.location}` : ''}
            {entry.visibility === 'private' && (
              <span className="ml-2 inline-flex items-center gap-1 text-[#C25934]">
                <Lock className="w-3 h-3" /> Private
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close entry"
            className="p-2 -mt-1 -mr-1 rounded-lg text-[#57534E] hover:bg-black/5 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-2 flex items-center gap-3">
          {entry.keepsake && (
            <div className="p-2 rounded-xl bg-[#FAF8F4] border border-[#E5E0D8] shrink-0">
              <KeepsakeSvg kind={entry.keepsake.kind} className="w-9 h-9" />
            </div>
          )}
          <div>
            <h2 className="text-2xl font-semibold tracking-tight text-[#1C1917]">
              {entry.title}
            </h2>
            {entry.keepsake && (
              <div className="text-xs text-[#57534E]">
                Keepsake: {entry.keepsake.label} · {entry.keepsake.placement}
              </div>
            )}
          </div>
        </div>

        {(entry.imageDataUrl || entry.illustrationPreset) && (
          <div className="mt-4 rounded-xl overflow-hidden border border-[#E5E0D8]">
            {entry.imageDataUrl ? (
              <img
                src={entry.imageDataUrl}
                alt={entry.title}
                referrerPolicy="no-referrer"
                className="w-full max-h-72 object-cover"
              />
            ) : entry.illustrationPreset ? (
              <PolaroidIllustration preset={entry.illustrationPreset} className="w-full h-56" />
            ) : null}
          </div>
        )}

        <p className="mt-4 text-[15px] leading-relaxed text-[#292524] whitespace-pre-line">
          {entry.content}
        </p>

        {canEdit && (
          <div className="mt-6 pt-4 border-t border-[#E5E0D8] flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onToggleVisibility(entry.id)}
                className="px-3 py-2 text-xs font-medium rounded-lg border border-[#D9D2C7] bg-white hover:bg-[#F3EFE7] text-[#1C1917] cursor-pointer"
              >
                {entry.visibility === 'public' ? 'Move to Private' : 'Publish to Website'}
              </button>

              {entry.keepsake && (
                <select
                  value={entry.keepsake.placement}
                  onChange={(e) =>
                    onMovePlacement(entry.id, e.target.value as KeepsakePlacement)
                  }
                  aria-label="Change keepsake placement"
                  className="px-2.5 py-2 text-xs rounded-lg border border-[#D9D2C7] bg-white"
                >
                  <option value="desk">On Desk</option>
                  <option value="bookshelf">On Bookshelf</option>
                  <option value="wall">On Wall</option>
                  <option value="private-drawer">In Private Drawer</option>
                </select>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                onDelete(entry.id);
                onClose();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg text-[#C25934] hover:bg-[#C25934]/10 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Remove
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

/* 3. Customize Space & Preservation Modal */
interface CustomizeSpaceModalProps {
  site: PersonalSite;
  onClose: () => void;
  onSave: (updates: {
    title: string;
    subtitle: string;
    handle: string;
    ownerName: string;
    companionName: string;
    companionSpecies: CompanionProfile['species'];
    preservationEnabled: boolean;
    preservationDedication: string;
  }) => void;
}

export const CustomizeSpaceModal: React.FC<CustomizeSpaceModalProps> = ({
  site,
  onClose,
  onSave,
}) => {
  const [title, setTitle] = useState(site.title);
  const [subtitle, setSubtitle] = useState(site.subtitle);
  const [handle, setHandle] = useState(site.handle);
  const [ownerName, setOwnerName] = useState(site.ownerName);
  const [companionName, setCompanionName] = useState(site.companion.name);
  const [companionSpecies, setCompanionSpecies] = useState<CompanionProfile['species']>(
    site.companion.species
  );
  const [preservationEnabled, setPreservationEnabled] = useState(site.preservation.enabled);
  const [preservationDedication, setPreservationDedication] = useState(
    site.preservation.dedication
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      title: title.trim() || site.title,
      subtitle: subtitle.trim(),
      handle: handle.trim() || site.handle,
      ownerName: ownerName.trim() || site.ownerName,
      companionName: companionName.trim() || site.companion.name,
      companionSpecies,
      preservationEnabled,
      preservationDedication: preservationDedication.trim(),
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-[#FAF8F4] border border-[#E5E0D8] shadow-xl p-6 space-y-5">
        <div className="flex items-center justify-between pb-3 border-b border-[#E5E0D8]">
          <div>
            <h2 className="text-xl font-semibold text-[#1C1917]">House &amp; Archive Settings</h2>
            <p className="text-xs text-[#57534E]">
              Personalize your address, pet companion, and long-term preservation settings.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-2 rounded-lg text-[#57534E] hover:bg-black/5 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#57534E] mb-1">House Title</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#D9D2C7] bg-white"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#57534E] mb-1">Your Name</label>
              <input
                type="text"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#D9D2C7] bg-white"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#57534E] mb-1">Web Address</label>
            <input
              type="text"
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono-tabular rounded-lg border border-[#D9D2C7] bg-white"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#57534E] mb-1">Subtitle</label>
            <input
              type="text"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-[#D9D2C7] bg-white"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#57534E] mb-1">
                Companion Name
              </label>
              <input
                type="text"
                value={companionName}
                onChange={(e) => setCompanionName(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#D9D2C7] bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#57534E] mb-1">
                Companion Character
              </label>
              <select
                value={companionSpecies}
                onChange={(e) =>
                  setCompanionSpecies(e.target.value as CompanionProfile['species'])
                }
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#D9D2C7] bg-white"
              >
                <option value="cat">Studio Cat</option>
                <option value="lantern">Memory Lantern</option>
                <option value="penguin">Garden Penguin</option>
                <option value="frog">Conservatory Frog</option>
              </select>
            </div>
          </div>

          <div className="rounded-xl border border-[#D9A441]/40 bg-[#FAF3E3] p-4 space-y-2.5">
            <label className="flex items-center gap-2 text-sm font-medium text-[#3F3116] cursor-pointer">
              <input
                type="checkbox"
                checked={preservationEnabled}
                onChange={(e) => setPreservationEnabled(e.target.checked)}
                className="rounded border-[#D9D2C7] text-[#2F6B4F]"
              />
              <Flame className="w-4 h-4 text-[#B88422]" />
              Enable Open Memory Archive Mode
            </label>
            <p className="text-xs text-[#6B5426] leading-relaxed">
              Keeps your public writings, keepsakes, and voice greeting open for friends even when you are away.
            </p>
            <textarea
              rows={2}
              value={preservationDedication}
              onChange={(e) => setPreservationDedication(e.target.value)}
              placeholder="Write a dedication note..."
              className="w-full px-3 py-2 text-xs rounded-lg border border-[#DFC99B] bg-white text-[#1C1917]"
            />
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm rounded-lg border border-[#D9D2C7] bg-white text-[#57534E] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium rounded-lg bg-[#2F6B4F] text-white hover:bg-[#265840] cursor-pointer"
            >
              Save Changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* 4. Take Your World With You: Static HTML + Live RSS + Portable Room Snapshot */
interface ExportPanelProps {
  site: PersonalSite;
  accessMode: AccessMode;
  onClose?: () => void;
}

export const ExportPanel: React.FC<ExportPanelProps> = ({ site, onClose }) => {
  const [copiedRss, setCopiedRss] = useState(false);
  const rssXml = generateRssXml(site);

  const handleCopyRss = () => {
    navigator.clipboard?.writeText(rssXml).catch(() => {});
    setCopiedRss(true);
    window.setTimeout(() => setCopiedRss(false), 2000);
  };

  const handleDownloadHtml = () => {
    const html = generateStaticHtmlSite(site);
    downloadTextFile(`${site.id}-little-internet.html`, html, 'text/html;charset=utf-8');
  };

  const handleDownloadRss = () => {
    downloadTextFile(`${site.id}-feed.xml`, rssXml, 'application/rss+xml;charset=utf-8');
  };

  const handleDownloadWorldJson = () => {
    downloadTextFile(
      `${site.id}-portable-world.json`,
      JSON.stringify(site, null, 2),
      'application/json;charset=utf-8'
    );
  };

  return (
    <div className="rounded-2xl border border-[#E5E0D8] bg-[#FFFDF9] p-6 space-y-6">
      <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#E5E0D8]">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-[#1C1917]">
            Take Your World With You
          </h2>
          <p className="mt-1 text-sm text-[#57534E]">
            Export a self-contained static HTML website, live RSS 2.0 feed, or your full portable room &amp; keepsake snapshot.
          </p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export panel"
            className="p-2 rounded-lg text-[#57534E] hover:bg-black/5 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-xl border border-[#E5E0D8] bg-[#FAF8F4] p-4 flex flex-col justify-between gap-4">
          <div>
            <div className="text-xs font-mono-tabular text-[#57534E]">Static HTML Site</div>
            <h3 className="mt-1 text-base font-semibold">Run Independently Offline</h3>
            <p className="mt-1.5 text-xs text-[#57534E] leading-relaxed">
              Downloads a complete single-file HTML personal website containing all public Living Pages, photos, and guestbook notes.
            </p>
          </div>
          <button
            type="button"
            onClick={handleDownloadHtml}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[40px] rounded-lg bg-[#2F6B4F] text-white text-xs font-medium hover:bg-[#265840] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Download Static HTML
          </button>
        </div>

        <div className="rounded-xl border border-[#E5E0D8] bg-[#FAF8F4] p-4 flex flex-col justify-between gap-4">
          <div>
            <div className="text-xs font-mono-tabular text-[#57534E]">RSS 2.0 XML Feed</div>
            <h3 className="mt-1 text-base font-semibold">Open Web Subscriptions</h3>
            <p className="mt-1.5 text-xs text-[#57534E] leading-relaxed">
              Generated live from {site.entries.filter((e) => e.visibility === 'public').length} public entries for any RSS reader.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyRss}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 min-h-[40px] rounded-lg border border-[#D9D2C7] bg-white hover:bg-[#F3EFE7] text-xs font-medium cursor-pointer"
            >
              {copiedRss ? <Check className="w-3.5 h-3.5 text-[#2F6B4F]" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedRss ? 'Copied XML' : 'Copy RSS'}
            </button>
            <button
              type="button"
              onClick={handleDownloadRss}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 min-h-[40px] rounded-lg border border-[#D9D2C7] bg-white hover:bg-[#F3EFE7] text-xs font-medium cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              XML
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-[#E5E0D8] bg-[#FAF8F4] p-4 flex flex-col justify-between gap-4">
          <div>
            <div className="text-xs font-mono-tabular text-[#57534E]">Portable World File</div>
            <h3 className="mt-1 text-base font-semibold">House + Memories JSON</h3>
            <p className="mt-1.5 text-xs text-[#57534E] leading-relaxed">
              Includes room architecture, furniture coordinates, keepsake placements, voice recordings, and every raw diary entry.
            </p>
          </div>
          <button
            type="button"
            onClick={handleDownloadWorldJson}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[40px] rounded-lg border border-[#D9D2C7] bg-white hover:bg-[#F3EFE7] text-xs font-medium cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export World JSON
          </button>
        </div>
      </div>

      <div>
        <div className="text-xs font-medium text-[#57534E] mb-2">
          Live RSS 2.0 XML Preview ({site.handle}/rss.xml)
        </div>
        <pre className="p-4 rounded-xl bg-[#1F1D1B] text-[#E9E3D8] text-xs font-mono-tabular overflow-x-auto max-h-60 leading-relaxed">
          {rssXml}
        </pre>
      </div>
    </div>
  );
};
