export type HouseStyle = 'loft' | 'cabin' | 'villa' | 'courtyard';
export type WallpaperTone = 'warm-linen' | 'sage-plaster' | 'blush-paper' | 'midnight-ink';
export type FloorTone = 'honey-oak' | 'cedar-plank' | 'stone-tile' | 'tatami-mat';
export type RoomLighting = 'morning-sun' | 'rainy-afternoon' | 'night-lamp';

export type WebsitePresentation = 'scrapbook' | 'journal' | 'retro-web';
export type AccessMode = 'owner' | 'visitor';
export type AppSection = 'house' | 'website' | 'neighborhood' | 'export';

export type EntryKind = 'diary' | 'photo' | 'postcard' | 'note' | 'sketch';
export type Visibility = 'public' | 'private';

export type KeepsakeKind =
  | 'seashell'
  | 'postcard'
  | 'teacup'
  | 'film-roll'
  | 'pressed-leaf'
  | 'pocket-book'
  | 'vinyl'
  | 'snowglobe';

export type KeepsakePlacement = 'desk' | 'bookshelf' | 'wall' | 'private-drawer';

export interface KeepsakeObject {
  kind: KeepsakeKind;
  label: string;
  placement: KeepsakePlacement;
  x: number; // percentage 12..88 inside room
  y: number; // percentage 34..82 inside room
}

export interface MemoryEntry {
  id: string;
  livingPageId: string;
  kind: EntryKind;
  title: string;
  content: string;
  date: string; // ISO YYYY-MM-DD
  location?: string;
  mood?: string;
  visibility: Visibility;
  imageDataUrl?: string;
  illustrationPreset?:
    | 'kyoto-torii'
    | 'rainy-window'
    | 'seaside-walk'
    | 'desk-tea'
    | 'film-camera'
    | 'book-stack';
  keepsake?: KeepsakeObject;
  spatial: {
    x: number;
    y: number;
    rotation: number;
    zIndex: number;
  };
}

export type FurnitureKind =
  | 'bookshelf'
  | 'sofa'
  | 'lamp'
  | 'tea-table'
  | 'corkboard'
  | 'vinyl-desk'
  | 'monstera'
  | 'fireplace'
  | 'writing-desk'
  | 'piano'
  | 'telescope'
  | 'retro-pc';

export interface CabinFurnitureItem {
  id: string;
  kind: FurnitureKind;
  label: string;
  x: number;
  y: number;
}

export interface CabinConfig {
  houseStyle: HouseStyle;
  wallpaper: WallpaperTone;
  floor: FloorTone;
  lighting: RoomLighting;
  items: CabinFurnitureItem[];
}

export interface LivingPage {
  id: string;
  title: string;
  subtitle: string;
  startedAt: string;
  accentColor: string;
}

export interface GardenPlant {
  id: string;
  name: string;
  species: 'hydrangea' | 'bonsai' | 'fern' | 'sunflower' | 'camellia' | 'sprout';
  stage: 1 | 2 | 3;
  plantedDate: string;
  linkedEntryTitle?: string;
  waterings: number;
}

export interface GuestbookEntry {
  id: string;
  author: string;
  siteHandle?: string;
  stamp: 'leaf' | 'tea' | 'mail' | 'candle' | 'camera';
  message: string;
  date: string;
  approved: boolean;
  isTribute?: boolean;
}

export interface VoiceTapeMessage {
  id: string;
  sender: string;
  date: string;
  durationSec: number;
  transcript: string;
  audioDataUrl?: string;
}

export interface AnsweringMachine {
  greetingText: string;
  recordedDate: string;
  durationSec: number;
  audioDataUrl?: string;
  messages: VoiceTapeMessage[];
}

export interface CompanionProfile {
  name: string;
  species: 'cat' | 'lantern' | 'penguin' | 'frog';
  tagline: string;
  currentAction: string;
  x: number;
  y: number;
}

export interface FriendDoor {
  targetSiteId: string;
  handle: string;
  title: string;
  note: string;
}

export interface PreservationSettings {
  enabled: boolean;
  dedication: string;
  allowTributeCandles: boolean;
  preservedSince?: string;
}

export interface WebsiteConfig {
  presentation: WebsitePresentation;
  marqueeText: string;
  musicTrack: 'rainy-lofi' | 'music-box' | 'late-night-jazz';
}

export interface PersonalSite {
  id: string;
  isOwnedByUser: boolean;
  handle: string;
  title: string;
  subtitle: string;
  ownerName: string;
  location: string;
  hitCount: number;
  website: WebsiteConfig;
  cabin: CabinConfig;
  livingPages: LivingPage[];
  entries: MemoryEntry[];
  garden: {
    season: 'spring' | 'summer' | 'autumn' | 'winter';
    waterCount: number;
    plants: GardenPlant[];
  };
  answeringMachine: AnsweringMachine;
  companion: CompanionProfile;
  guestbook: GuestbookEntry[];
  friendDoors: FriendDoor[];
  preservation: PreservationSettings;
}

export interface CompanionMessage {
  id: string;
  role: 'user' | 'companion';
  text: string;
  mode: AccessMode;
  citedTitles?: string[];
  timestamp: string;
}
