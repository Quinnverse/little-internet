import type { ThemeTokens } from './design.ts'
import * as D from './designOps.ts'
import type { DesignOp } from './designOps.ts'

/**
 * Rooms to start a website from. Not "styles" — a style decides what the widgets look like, a room decides what
 * standing in the page feels like: what colour the wall is, how soft the light is, how far apart the furniture sits.
 *
 * They exist because an empty canvas with forty knobs is the reason most personal sites end up looking like a
 * settings panel. Pick a room first, then move one chair.
 */
export type WarmPresetId = 'warm-room' | 'autumn-paper' | 'night-lamp'

export type WarmPreset = {
  id: WarmPresetId
  name: { en: string; zh: string }
  blurb: { en: string; zh: string }
  tokens: Partial<ThemeTokens>
}

export const WARM_PRESETS: readonly WarmPreset[] = [
  {
    id: 'warm-room',
    name: { en: 'A warm room', zh: '暖屋子' },
    blurb: { en: 'Paper walls, a lamp on, everything soft-edged.', zh: '纸墙面，灯开着，边角都是软的。' },
    tokens: {
      bg: '#f7e8d4', pattern: 'none', patternColor: '#ecd7bd',
      text: '#3d2b22', muted: '#7d6353', accent: '#c2703d', link: '#a3542c',
      panel: '#fffaf2', panelText: '#3d2b22',
      headingFont: 'book', bodyFont: 'book', baseSize: 16, titleSize: 34,
      border: 'none', borderColor: '#e2cab0', borderWidth: 0, radius: 14,
      shadow: 'soft', look: 'note', divider: 'line', width: 'normal', headerAlign: 'center',
    },
  },
  {
    id: 'autumn-paper',
    name: { en: 'Autumn paper', zh: '秋天的纸' },
    blurb: { en: 'Dotted paper, handwriting, a little warm dust.', zh: '点阵纸，手写的字，一点暖灰。' },
    tokens: {
      bg: '#f3ead6', pattern: 'dots', patternColor: '#ded0b6',
      text: '#41311f', muted: '#7f6a52', accent: '#b4693c', link: '#8d4a26',
      panel: '#fbf4e4', panelText: '#41311f',
      headingFont: 'hand', bodyFont: 'book', baseSize: 16, titleSize: 36,
      border: 'none', borderColor: '#dccbb0', borderWidth: 0, radius: 10,
      shadow: 'soft', look: 'tape', divider: 'flowers', width: 'normal', headerAlign: 'left',
    },
  },
  {
    id: 'night-lamp',
    name: { en: 'Night, one lamp', zh: '夜里的一盏灯' },
    blurb: { en: 'A dark room where the photos are the only light.', zh: '暗房间，照片是唯一的光。' },
    tokens: {
      bg: '#2a293c', pattern: 'stars', patternColor: '#3d3a58',
      text: '#f1e6d4', muted: '#b6a992', accent: '#f0b06a', link: '#ffc98a',
      panel: '#35324a', panelText: '#f1e6d4',
      headingFont: 'book', bodyFont: 'book', baseSize: 16, titleSize: 34,
      border: 'none', borderColor: '#4a4666', borderWidth: 0, radius: 16,
      shadow: 'soft', look: 'plain', divider: 'line', width: 'normal', headerAlign: 'center',
    },
  },
] as const

/**
 * Applying a room is not only a token swap: a starter site paints each widget with its own colours, which would sit
 * inside a warm room like yellow stickers on a cream wall. Clearing those overrides lets the room show through, so
 * every panel takes the room's paper, ink and soft edge. Widgets you coloured by hand later keep their colour until
 * you clear it yourself.
 */
export const warmRoom = (tokens: Partial<ThemeTokens>): DesignOp => (d) => {
  const next = D.setTokens(tokens)(d)
  return {
    ...next,
    widgets: next.widgets.map((w) => ({
      ...w,
      // The starter widgets are little paper notes with drawn textures; inside a room they become plain panels that
      // take the room's paper and ink. Nothing loses its content, only its sticker.
      style: { ...w.style, bg: undefined, fg: undefined, look: 'plain' as const, tilt: 0 },
    })),
  }
}
