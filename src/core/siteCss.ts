import { FONT_STACKS, freeBoxes, freeCanvasHeight, freeReadingOrder, freeZIndex, pageWidgets, type DividerId, type PatternId, type SiteDesign, type ThemeTokens } from './design.ts'
import { ROOM_CSS } from './roomCss.ts'
import { assetPath, type Project } from './schema.ts'

/**
 * style.css for a design. Every value placed in CSS comes from an enum, a validated #rrggbb colour,
 * a bounded number, or a validated id, so owner input cannot break out of a declaration.
 * Layout is a CSS grid: N columns on wide screens, 2 on phones. The one use of absolute positioning
 * is a free-canvas page, and only inside @media (min-width:641px): phones always get the grid (in reading
 * order via CSS `order`), so nothing can overflow a phone screen. All numbers of a free page pass through freeBox (clamped, rounded).
 */
export function designCss(pub: Project, url: (path: string) => string): string {
  const d = pub.web.draft
  const t = d.tokens
  const bgAsset = t.bgAssetId ? pub.assets.find((a) => a.id === t.bgAssetId) : undefined
  const bgImage = bgAsset ? `url("${url(assetPath(bgAsset.id, bgAsset.mime))}")` : ''
  return [vars(t), background(t, bgImage), BASE, LOOKS, styleCss(d.style), DIVIDER_CSS, GHOST_CSS, widgetRules(d), ROOM_CSS].join('\n')
}

/**
 * A style's own sheet, on top of the tokens. `keepsake` is the hand-set one: the tokens give it warm
 * paper and one accent, and this gives it the things tokens cannot express — a hero with an ornament,
 * a grain layer, photographed edges on the gallery, and a guestbook button that looks pressed rather
 * than borrowed from a desktop toolkit. It is scoped to `body.style-keepsake`, so no other design
 * inherits a single rule.
 */
function styleCss(style: string): string {
  return style === 'keepsake' ? KEEPSAKE_CSS : style === 'starry' ? STARRY_CSS : ''
}

const STAR_ORNAMENT = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M12 1.4l2.2 7.4 7.4 2.2-7.4 2.2L12 20.6l-2.2-7.4L2.4 11l7.4-2.2z' fill='%23b4553f'/%3E%3C/svg%3E")`

const KEEPSAKE_CSS = `
/* One sheet of paper on a warm table. The homepage is not a dashboard of cards: the page itself is the
   object, and the writing on it is separated by rules, not by boxes. */
body.style-keepsake{background:radial-gradient(120% 70% at 50% -12%,#f3e4c9 0%,#eeddc0 40%,#e8d6b6 72%,#e2cfae 100%) fixed;color:#2b2620;-webkit-font-smoothing:antialiased}
body.style-keepsake::before{content:"";position:fixed;inset:0;z-index:0;pointer-events:none;opacity:.55;mix-blend-mode:multiply;background-image:repeating-linear-gradient(0deg,rgba(120,98,66,.05) 0 1px,transparent 1px 4px),repeating-linear-gradient(90deg,rgba(120,98,66,.028) 0 1px,transparent 1px 5px),radial-gradient(120% 90% at 50% 0%,transparent 55%,rgba(120,96,60,.13) 100%)}
body.style-keepsake .wrap{position:relative;z-index:1;max-width:1000px;margin:34px auto;padding:0 56px 44px;background:linear-gradient(180deg,#fffdf7,#fdf8ee 60%,#fbf4e7);border:1px solid rgba(176,150,112,.4);border-radius:3px;box-shadow:0 2px 0 rgba(255,255,255,.9) inset,0 44px 80px -52px rgba(74,52,24,.75),0 10px 24px -18px rgba(74,52,24,.35)}
body.style-keepsake .site-header{padding:52px 0 26px;margin:0 0 34px;border-bottom:1px solid #d9c7a7;text-align:center}
body.style-keepsake .site-header::before{content:"";display:block;width:26px;height:26px;margin:0 auto 18px;background:${STAR_ORNAMENT} center/contain no-repeat;opacity:.85}
body.style-keepsake .site-title{font-family:var(--hfont);font-size:clamp(34px,6.6vw,var(--title));line-height:.98;font-weight:600;letter-spacing:-.028em}
body.style-keepsake .site-title a{color:#241f19;text-decoration:none}
body.style-keepsake .tagline{margin:16px 0 0;font-family:var(--font);font-size:11px;letter-spacing:.3em;text-transform:uppercase;color:#937d5c}
body.style-keepsake .site-nav{margin:18px 0 0;justify-content:center;gap:8px 26px;font-family:var(--font)}
body.style-keepsake .site-nav a{padding:4px 0;font:600 10.5px/1 var(--font);letter-spacing:.2em;text-transform:uppercase;color:#8a6a4a;text-decoration:none}
body.style-keepsake .site-nav a[aria-current=page]{color:#b4553f;text-decoration:none;border-bottom:1px solid #d9a48f}
body.style-keepsake .w{padding:0 0 6px;background:transparent;border:0;box-shadow:none;border-radius:0}
body.style-keepsake .w h2{font-family:var(--hfont);font-size:11px;letter-spacing:.28em;text-transform:uppercase;color:#a4705a;margin:0 0 16px;font-weight:600}
body.style-keepsake .w h2::after{width:22px;height:1px;background:#cdae8b;opacity:.95;margin-top:12px}
body.style-keepsake .w p{font-size:16.5px;line-height:1.76;color:#3a332b}
body.style-keepsake .w.t-welcome{padding:0 4px 24px}
body.style-keepsake .w.t-welcome h2{display:none}
body.style-keepsake .w.t-welcome p{font-family:var(--hfont);font-size:clamp(18px,2.3vw,24px);line-height:1.55;color:#3b332a;max-width:32ch;margin:0 auto;text-align:center;font-style:italic}
body.style-keepsake .w.t-gallery{padding:0 0 10px}
body.style-keepsake .gallery{grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:16px}
body.style-keepsake .gallery img{aspect-ratio:4/5;object-fit:cover;border:7px solid #fffdf8;border-bottom-width:26px;border-radius:1px;box-shadow:0 18px 28px -20px rgba(72,50,24,.7)}
body.style-keepsake .about-photo{aspect-ratio:3/4;object-fit:cover;max-width:168px;border-radius:2px;box-shadow:0 14px 22px -18px rgba(72,50,24,.7)}
body.style-keepsake .entries li{border-top:1px solid #e8dcc4;padding:13px 0}
body.style-keepsake .entries li:first-child{border-top:0;padding-top:0}
body.style-keepsake .entry-title{font-family:var(--hfont);font-size:1.05em;color:#7b3b2a}
body.style-keepsake .entry time,body.style-keepsake .gb-list time{color:#a28d70;font-size:.76em;letter-spacing:.06em}
body.style-keepsake .entry img{border-radius:1px;box-shadow:0 12px 20px -14px rgba(72,50,24,.6)}
body.style-keepsake .w.t-divider{padding:0;position:relative}
body.style-keepsake .dv-line{height:1px;margin:20px 0;background:linear-gradient(90deg,transparent,#cdb794 22%,#cdb794 78%,transparent)}
body.style-keepsake .w.t-divider::after{content:"";position:absolute;left:50%;top:50%;width:10px;height:10px;margin:-5px 0 0 -5px;background:${STAR_ORNAMENT} center/contain no-repeat;opacity:.7}
body.style-keepsake .gb-form{gap:8px}
body.style-keepsake .gb-form input,body.style-keepsake .gb-form textarea{background:#fffdf7;border:1px solid #dccaa9;border-radius:6px;color:#2b2620;font-family:var(--font)}
body.style-keepsake .gb-form input:focus,body.style-keepsake .gb-form textarea:focus{outline:2px solid #c99a7d;outline-offset:1px}
body.style-keepsake .gb-form button,body.style-keepsake .copy-btn{background:#b4553f;color:#fff8ee;border:0;border-radius:999px;padding:11px 22px;font:600 12px/1 var(--font);letter-spacing:.12em;text-transform:uppercase;box-shadow:0 10px 18px -12px rgba(120,50,30,.9)}
body.style-keepsake .ring-btn{background:transparent;border:1px solid #cbae8a;color:#8a5237;border-radius:999px;padding:9px 15px;font:600 10.5px/1 var(--font);letter-spacing:.16em;text-transform:uppercase}
body.style-keepsake .ring-btn:hover{background:#f7e6cf}
body.style-keepsake .gb-list li{border-top:1px solid #e8dcc4;padding:12px 0}
body.style-keepsake .links-list li{margin:7px 0}
body.style-keepsake .links-list a{text-decoration:none;border-bottom:1px solid #e0cbb0}
body.style-keepsake .books li{border-left:2px solid #d3ae8c;padding-left:14px}
body.style-keepsake .site-footer{margin-top:46px;padding:20px 0 0;border-top:1px solid #dccdb2;color:#9c886b;font-size:10.5px;letter-spacing:.16em;text-transform:uppercase;text-align:center}
body.style-keepsake .site-footer a{color:#8a5237;text-decoration:none;border-bottom:1px solid #dcc0a0}
body.style-keepsake .demo-banner{background:#f6e7cd;color:#7b4a33;border:1px solid #d7bb95;border-radius:999px;font:600 10.5px/1.4 var(--font);letter-spacing:.1em;text-transform:uppercase}
body.style-keepsake .welcome-banner{border:0;border-top:1px solid #d9c7a7;border-bottom:1px solid #d9c7a7;color:#8a5237;font:400 11px/2.2 var(--font);letter-spacing:.2em;text-transform:uppercase;margin-top:18px}
/* A section with nothing in it is not shown at all: an empty homepage should look quiet, not unfinished. */
body.style-keepsake .w:has(> p.muted:last-child){display:none}
@media (max-width:640px){
  body.style-keepsake .wrap{margin:0;border:0;border-radius:0;padding:0 18px 26px}
  body.style-keepsake .site-header{padding:38px 0 20px;margin-bottom:22px}
  body.style-keepsake .site-header::before{width:20px;height:20px;margin-bottom:12px}
  body.style-keepsake .w{padding:0 0 4px}
  body.style-keepsake .w.t-welcome{padding:0 0 18px}
  body.style-keepsake .gallery{grid-template-columns:repeat(auto-fill,minmax(128px,1fr));gap:10px}
  body.style-keepsake .gallery img{border-width:5px;border-bottom-width:18px}
}
`


const GOLD_STAR = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M12 1.4l2.2 7.4 7.4 2.2-7.4 2.2L12 20.6l-2.2-7.4L2.4 11l7.4-2.2z' fill='%23e8c872'/%3E%3C/svg%3E")`

const STARRY_CSS = `
/* Starry Cabinet. A night sky behind a wooden collector's cabinet: gold hairlines, framed plates, one
   warm glow. Every rule is scoped to body.style-starry, uses only enum values and the tokens, and
   fetches nothing but the inline star glyph. */
body.style-starry{-webkit-font-smoothing:antialiased}
body.style-starry::before{content:"";position:fixed;inset:0;z-index:0;pointer-events:none;background:radial-gradient(60% 46% at 12% 4%,rgba(112,88,214,.30),transparent 70%),radial-gradient(54% 42% at 92% 18%,rgba(232,200,114,.12),transparent 72%),radial-gradient(90% 60% at 50% 112%,rgba(60,92,190,.28),transparent 70%)}
body.style-starry .wrap{position:relative;z-index:1;padding:30px 20px 48px}
body.style-starry .site-header{padding:36px 0 26px;margin:0 0 30px;border-bottom:0;text-align:center;position:relative}
body.style-starry .site-header::before{content:"";display:block;width:30px;height:30px;margin:0 auto 14px;background:${GOLD_STAR} center/contain no-repeat;filter:drop-shadow(0 0 10px rgba(232,200,114,.65))}
body.style-starry .site-header::after{content:"";display:block;height:1px;max-width:520px;margin:26px auto 0;background:linear-gradient(90deg,transparent,#c9a85c 18%,#c9a85c 82%,transparent);opacity:.8}
body.style-starry .site-title{font-family:var(--hfont);font-size:clamp(34px,7vw,var(--title));line-height:1.02;font-weight:500;letter-spacing:.01em}
body.style-starry .site-title a{color:#f6e7b8;text-decoration:none;text-shadow:0 0 28px rgba(232,200,114,.35)}
body.style-starry .tagline{margin:14px 0 0;font-family:var(--font);font-size:12px;letter-spacing:.32em;text-transform:uppercase;color:#a9b1d6}
body.style-starry .site-nav{margin:16px 0 0;justify-content:center;gap:8px 24px;font-family:var(--font)}
body.style-starry .site-nav a{font:600 11px/1 var(--font);letter-spacing:.2em;text-transform:uppercase;color:#d9c486;text-decoration:none;padding:6px 0}
body.style-starry .site-nav a[aria-current=page]{color:#fff1c2;text-decoration:none;border-bottom:1px solid #c9a85c}
body.style-starry .welcome-banner{border:0;border-top:1px solid rgba(201,168,92,.5);border-bottom:1px solid rgba(201,168,92,.5);color:#f2d98d;font:400 12px/2.3 var(--font);letter-spacing:.24em;text-transform:uppercase;margin:20px auto 0;max-width:640px}
body.style-starry .demo-banner{background:#171f4d;color:#f2d98d;border:1px solid #8a7544;font:600 11px/1.4 var(--font);letter-spacing:.12em;text-transform:uppercase}
body.style-starry .w{min-width:0}
body.style-starry .w.look-panel{background:linear-gradient(180deg,rgba(22,31,78,.92),rgba(14,20,56,.94));border:1px solid rgba(201,168,92,.5);border-radius:6px;padding:20px 22px 22px;box-shadow:0 0 0 4px rgba(8,12,36,.65),0 22px 44px -26px rgba(0,0,0,.9),inset 0 1px 0 rgba(255,236,170,.08)}
body.style-starry .w.look-panel:hover{border-color:rgba(232,200,114,.85)}
body.style-starry .w h2{display:flex;align-items:center;gap:.7em;font-family:var(--hfont);font-size:12px;font-weight:600;letter-spacing:.26em;text-transform:uppercase;color:#e8c872;margin:0 0 16px}
body.style-starry .w h2::before{content:"";width:7px;height:7px;flex:none;background:#e8c872;transform:rotate(45deg);box-shadow:0 0 10px rgba(232,200,114,.8)}
body.style-starry .w h2::after{content:"";flex:1;height:1px;margin:0;background:linear-gradient(90deg,rgba(201,168,92,.55),transparent);opacity:1}
body.style-starry .w p{font-size:16.5px;line-height:1.72;color:#e4dfcf}
body.style-starry .w.t-welcome{padding:6px 4px 10px}
body.style-starry .w.t-welcome h2{display:block;font-size:clamp(22px,3.4vw,34px);font-weight:500;letter-spacing:.02em;text-transform:none;line-height:1.2;color:#f6e7b8;text-align:center;margin:0 0 14px}
body.style-starry .w.t-welcome h2::before,body.style-starry .w.t-welcome h2::after{display:none}
body.style-starry .w.t-welcome p{font-family:var(--hfont);font-style:italic;font-size:clamp(16px,2vw,20px);line-height:1.6;color:#cfd4ee;max-width:34ch;margin:0 auto;text-align:center}
body.style-starry .w.t-sticker{align-self:center}
body.style-starry .w.t-sticker svg{filter:drop-shadow(0 0 12px rgba(232,200,114,.5))}
body.style-starry .gallery{grid-template-columns:repeat(auto-fit,minmax(150px,230px));justify-content:center;gap:20px}
body.style-starry .gallery li{margin:0}
body.style-starry .gallery img{aspect-ratio:1;object-fit:contain;padding:8px;background:#070b26;border:1px solid #c9a85c;border-radius:2px;box-shadow:0 0 0 5px rgba(8,12,36,.8),0 0 36px -6px rgba(232,200,114,.35)}
body.style-starry .gallery a:hover img{box-shadow:0 0 0 5px rgba(8,12,36,.8),0 0 44px -2px rgba(232,200,114,.6)}
body.style-starry .entries li{border-top:1px solid rgba(201,168,92,.22);padding:14px 0}
body.style-starry .entries li:first-child{border-top:0;padding-top:0}
body.style-starry .entry-title{font-family:var(--hfont);font-size:1.12em;font-weight:500;color:#f6e7b8}
body.style-starry .entry time,body.style-starry .gb-list time,body.style-starry .creation time{display:block;font:600 11px/1.6 var(--font);letter-spacing:.18em;text-transform:uppercase;color:#c9a85c;opacity:1;margin:2px 0 4px}
body.style-starry .entry p{color:#cdd2ec;opacity:1}
body.style-starry .entry img{border:1px solid rgba(201,168,92,.7);border-radius:2px;background:#070b26;padding:3px;object-fit:cover}
body.style-starry .creation{text-align:center}
body.style-starry .creation img{max-height:340px;object-fit:contain;background:#070b26;padding:10px;border:1px solid #c9a85c;border-radius:2px;box-shadow:0 0 0 6px rgba(8,12,36,.8),0 0 56px -4px rgba(232,200,114,.45)}
body.style-starry .creation-caption{font-family:var(--hfont);font-style:italic;color:#cfd4ee}
body.style-starry .keepsakes li{margin:10px 0}
body.style-starry .keepsakes a{color:#f2d98d;text-decoration:none;border-bottom:1px solid rgba(201,168,92,.3);padding-bottom:6px}
body.style-starry .keepsake-kind{color:#e8c872;border-color:rgba(232,200,114,.6);opacity:1;background:rgba(232,200,114,.08)}
body.style-starry .books li{border-left:2px solid #c9a85c}
body.style-starry .w.t-divider{padding:0;background:transparent;border:0;box-shadow:none}
body.style-starry .dv-stars{height:18px;margin:6px 0;opacity:.9;filter:drop-shadow(0 0 6px rgba(255,210,63,.4))}
body.style-starry .gb-form{gap:8px}
body.style-starry .gb-form input,body.style-starry .gb-form textarea{background:#080c28;border:1px solid rgba(201,168,92,.55);border-radius:4px;color:#ece6d6;font-family:var(--font)}
body.style-starry .gb-form input:focus,body.style-starry .gb-form textarea:focus{outline:2px solid #e8c872;outline-offset:1px}
body.style-starry .gb-form button,body.style-starry .copy-btn{background:linear-gradient(180deg,#f2d98d,#c9a85c);color:#1a1530;border:0;border-radius:999px;padding:11px 22px;font:700 12px/1 var(--font);letter-spacing:.14em;text-transform:uppercase;box-shadow:0 10px 22px -12px rgba(232,200,114,.7)}
body.style-starry .ring-btn{background:transparent;border:1px solid rgba(201,168,92,.7);color:#f2d98d;border-radius:999px;padding:9px 15px;font:600 11px/1 var(--font);letter-spacing:.16em;text-transform:uppercase}
body.style-starry .ring-btn:hover{background:rgba(232,200,114,.12)}
body.style-starry .gb-list li{border-top:1px solid rgba(201,168,92,.22);padding:12px 0}
body.style-starry .links-list li{margin:8px 0}
body.style-starry .links-list a{text-decoration:none;border-bottom:1px solid rgba(201,168,92,.4)}
body.style-starry .badge-code{background:#080c28;color:#cdd2ec;border:1px solid rgba(201,168,92,.45)}
body.style-starry .ghost-bubble{background:#10173d;color:#ece6d6;border:1px solid rgba(201,168,92,.6)}
body.style-starry .ghost-bubble a{color:#f2d98d}
body.style-starry .site-footer{margin-top:44px;padding:22px 0 0;border-top:1px solid rgba(201,168,92,.35);color:#a9b1d6;font-size:11px;letter-spacing:.18em;text-transform:uppercase;text-align:center}
body.style-starry .site-footer a{color:#f2d98d;text-decoration:none;border-bottom:1px solid rgba(201,168,92,.5)}
body.style-starry:not(.is-preview) .w:has(> p.muted:last-child){display:none}
@media (max-width:640px){
  body.style-starry .wrap{padding:16px 14px 34px}
  body.style-starry .site-header{padding:26px 0 18px;margin-bottom:20px}
  body.style-starry .w.look-panel{padding:16px 16px 18px}
  body.style-starry .gallery{grid-template-columns:repeat(auto-fill,minmax(132px,1fr));gap:14px}
  body.style-starry .w p{font-size:16px}
}
@media (prefers-reduced-motion:reduce){
  body.style-starry .w.look-panel{transition:none}
}
/* end starry */
`

/** Width of the page column (px) for each page-width setting. */
export const SITE_WIDTHS = { narrow: 700, normal: 980, wide: 1220 } as const
const WIDTH = SITE_WIDTHS
const enc = (c: string) => c.replace('#', '%23')

function vars(t: ThemeTokens): string {
  const shadow = t.shadow === 'soft' ? '0 6px 18px rgba(0,0,0,.14)' : t.shadow === 'hard' ? '4px 4px 0 rgba(0,0,0,.55)' : 'none'
  const borderStyle =
    t.border === 'window' ? 'outset' : t.border === 'pixel' ? 'solid' : t.border === 'none' ? 'none' : t.border
  return `:root{--bg:${t.bg};--fg:${t.text};--muted:${t.muted};--accent:${t.accent};--link:${t.link};--panel:${t.panel};--panel-fg:${t.panelText};--pattern:${t.patternColor};--hfont:${FONT_STACKS[t.headingFont]};--font:${FONT_STACKS[t.bodyFont]};--size:${t.baseSize}px;--bw:${t.border === 'none' ? 0 : t.borderWidth}px;--bs:${borderStyle};--bc:${t.borderColor};--radius:${t.radius}px;--shadow:${shadow};--maxw:${WIDTH[t.width]}px;--title:${t.titleSize}px;--halign:${t.headerAlign}}`
}

function patternImage(p: PatternId, c: string): string {
  switch (p) {
    case 'none':
      return ''
    case 'stars':
      return `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='64' height='64' shape-rendering='crispEdges'%3E%3Cg fill='${enc(c)}'%3E%3Crect x='10' y='8' width='2' height='2'/%3E%3Crect x='9' y='9' width='4' height='1' opacity='.6'/%3E%3Crect x='44' y='20' width='1' height='1'/%3E%3Crect x='30' y='40' width='2' height='2'/%3E%3Crect x='54' y='52' width='1' height='1'/%3E%3Crect x='18' y='54' width='1' height='1'/%3E%3Crect x='52' y='4' width='1' height='1' opacity='.7'/%3E%3C/g%3E%3C/svg%3E")`
    case 'dots':
      return `radial-gradient(${c} 1.6px, transparent 1.8px)`
    case 'grid':
      return `linear-gradient(${c} 1px, transparent 1px), linear-gradient(90deg, ${c} 1px, transparent 1px)`
    case 'checker':
      return `conic-gradient(${c} 25%, transparent 0 50%, ${c} 0 75%, transparent 0)`
    case 'stripes':
      return `repeating-linear-gradient(45deg, ${c} 0 10px, transparent 10px 22px)`
    case 'hearts':
      return `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='48' height='48'%3E%3Cpath fill='${enc(c)}' d='M12 18c-3-3-8-1-8 3 0 4 8 8 8 8s8-4 8-8c0-4-5-6-8-3z'/%3E%3Cpath fill='${enc(c)}' d='M36 42c-2-2-6-1-6 2s6 6 6 6 6-3 6-6-4-4-6-2z' opacity='.7'/%3E%3C/svg%3E")`
    case 'paper':
      return `repeating-linear-gradient(0deg, transparent 0 27px, ${c} 27px 28px)`
    case 'waves':
      return `radial-gradient(circle at 50% 100%, transparent 9px, ${c} 10px 12px, transparent 13px)`
    case 'sparkle':
      return `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='80' height='80'%3E%3Cpath fill='${enc(c)}' d='M20 10l2 6 6 2-6 2-2 6-2-6-6-2 6-2z'/%3E%3Cpath fill='${enc(c)}' d='M60 48l1.5 4 4 1.5-4 1.5-1.5 4-1.5-4-4-1.5 4-1.5z' opacity='.7'/%3E%3C/svg%3E")`
  }
}

const PATTERN_SIZE: Record<PatternId, string> = {
  none: 'auto',
  stars: '64px 64px',
  dots: '18px 18px',
  grid: '24px 24px',
  checker: '32px 32px',
  stripes: 'auto',
  hearts: '48px 48px',
  paper: 'auto',
  waves: '28px 14px',
  sparkle: '80px 80px',
}

function background(t: ThemeTokens, bgImage: string): string {
  const pattern = patternImage(t.pattern, t.patternColor)
  const layers = [bgImage, pattern].filter(Boolean)
  if (!layers.length) return 'body{background:var(--bg)}'
  const sizes = [bgImage ? (t.bgFit === 'cover' ? 'cover' : 'auto') : '', pattern ? PATTERN_SIZE[t.pattern] : ''].filter(Boolean)
  const repeat = [bgImage ? (t.bgFit === 'cover' ? 'no-repeat' : 'repeat') : '', pattern ? 'repeat' : ''].filter(Boolean)
  const attach = bgImage && t.bgFit === 'cover' ? ';background-attachment:fixed' : ''
  return `body{background-color:var(--bg);background-image:${layers.join(',')};background-size:${sizes.join(',')};background-repeat:${repeat.join(',')}${attach}}`
}

const BASE = `*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;color:var(--fg);font-family:var(--font);font-size:var(--size);line-height:1.55;overflow-wrap:anywhere}
a{color:var(--link)}
img{max-width:100%}
.wrap{max-width:var(--maxw);margin:0 auto;padding:20px 16px 32px;overflow-x:clip}
.site-header{text-align:var(--halign);margin-bottom:22px;padding-bottom:14px;border-bottom:1px solid color-mix(in srgb,var(--fg) 12%,transparent)}
.site-header .site-title{letter-spacing:-.015em}
.site-header .tagline{font-size:.95em;letter-spacing:.01em}
.site-title{font-family:var(--hfont);font-size:clamp(24px,7vw,var(--title));line-height:1.1;font-weight:700;margin:0}
.site-title a{color:var(--fg);text-decoration:none}
.tagline{color:var(--muted);margin:6px 0 0}
.demo-banner{display:inline-block;margin:0 0 10px;padding:4px 10px;border-radius:99px;background:#fff6c2;color:#4a3a10;border:1px solid #c9a93a;font:600 12px/1.3 system-ui,sans-serif}
.welcome-banner{margin:12px 0 0;padding:6px 12px;border:1px dashed var(--accent);color:var(--accent);font-weight:700;overflow:hidden;white-space:nowrap}
.welcome-banner span{display:inline-block;padding-left:100%;animation:li-marquee 16s linear infinite}
@keyframes li-marquee{to{transform:translateX(-100%)}}
.site-nav{display:flex;flex-wrap:wrap;gap:6px 14px;margin-top:12px;justify-content:var(--halign)}
.site-nav{font-family:var(--hfont)}
.site-nav a{padding:6px 2px;font-weight:700}
.site-nav a[aria-current=page]{text-decoration:underline wavy var(--accent);text-underline-offset:5px}
.muted,.date{color:var(--muted)}
.small{font-size:.85em}
.page-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,calc((100% - 42px)/4)),1fr));gap:14px 14px;align-items:start}
.cols-1{--cols:1}.cols-2{--cols:2}.cols-3{--cols:3}.cols-4{--cols:4}
@media (max-width:560px){
  .page-grid{grid-template-columns:1fr!important}
  .w{grid-column:1/-1!important;min-width:0}
  .wrap{padding:16px 12px 28px}
  .site-title{font-size:clamp(22px,8vw,34px)}
  .gallery{grid-template-columns:repeat(auto-fill,minmax(96px,1fr))}
  .with-excerpts .entry img{width:72px;height:72px;margin-left:8px}
  .construction svg{display:none}
}
.w{min-width:0;grid-column:span 1}
.w h2{font-family:var(--hfont);font-size:1.2em;line-height:1.2;margin:0 0 10px}
.w h2::after{content:'';display:block;width:26px;height:2px;margin-top:7px;background:var(--accent);opacity:.45}
.w p{margin:0 0 8px}
.w p:last-child{margin-bottom:0}
.w ul{margin:0;padding:0;list-style:none}
.entries li{padding:6px 0;border-top:1px dashed color-mix(in srgb,currentColor 25%,transparent)}
.entries li:first-child{border-top:0}
.entry{display:block;color:inherit;text-decoration:none}
.entry img{width:100%;max-height:180px;object-fit:cover;display:block;margin-bottom:6px;border-radius:calc(var(--radius) / 2);box-shadow:0 6px 18px rgba(50,36,24,.16)}
.entry-title{display:block;font-weight:700;color:var(--link)}
.entry time,.gb-list time{font-size:.8em;opacity:.75}
.entry p{margin:4px 0 0;opacity:.85}
.with-excerpts li{display:flow-root}
.with-excerpts .entry img{float:right;width:96px;height:96px;max-height:none;margin:2px 0 6px 12px;object-fit:cover}
.gallery{display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:10px}
.gallery img{width:100%;aspect-ratio:1;object-fit:cover;display:block;border-radius:calc(var(--radius) / 2);box-shadow:0 5px 14px rgba(50,36,24,.14)}
.books li{padding:6px 0 6px 12px;border-left:4px solid var(--accent);margin:6px 0}
.book-title{display:block;font-weight:700}
.book-author,.book-note{display:block;font-size:.88em;opacity:.8}
.creation{display:block;color:inherit;text-decoration:none}
.creation img{width:100%;max-height:260px;object-fit:cover;display:block;margin-bottom:6px;border-radius:calc(var(--radius) / 2)}
.creation time{display:block;font-size:.8em;opacity:.75}
.creation-caption{margin-top:6px}
.keepsakes li{margin:6px 0}
.keepsakes a{display:block;color:inherit;text-decoration:none}
.keepsake-kind{display:inline-block;font-size:.72em;text-transform:uppercase;letter-spacing:.08em;padding:1px 6px;border:1px solid currentColor;border-radius:99px;margin-right:6px;opacity:.75}
.w audio{width:100%;height:40px}
.rec-meta{font-size:.85em;opacity:.8}
.about-photo{float:right;width:38%;max-width:180px;margin:0 0 8px 12px;border-radius:var(--radius)}
.gb-form{display:grid;gap:6px;margin:8px 0}
.gb-form input,.gb-form textarea{font:inherit;padding:8px;border:1px solid color-mix(in srgb,currentColor 40%,transparent);border-radius:4px;background:rgba(255,255,255,.9);color:#222;min-height:44px}
.gb-form textarea{min-height:80px}
.gb-form button,.copy-btn,.ring-btn{font:inherit;font-weight:700;min-height:44px;padding:8px 14px;border:2px outset #ddd;background:#efefef;color:#111;cursor:pointer;border-radius:3px;text-decoration:none;display:inline-flex;align-items:center;justify-content:center}
.gb-trap{position:absolute;left:-9999px;width:1px;height:1px;opacity:0}
.gb-list li{padding:8px 0;border-top:1px dotted color-mix(in srgb,currentColor 30%,transparent)}
.gb-list li:first-child{border-top:0}
.links-list li{margin:4px 0}
.links-buttons{display:flex;flex-wrap:wrap;gap:6px}
.badge88{display:inline-block;width:88px;max-width:100%;height:31px;image-rendering:pixelated;vertical-align:middle;overflow:hidden}
.badge-text{display:inline-flex;align-items:center;justify-content:center;font:700 10px/1.05 Verdana,Tahoma,sans-serif;text-transform:uppercase;text-align:center;padding:2px;border:2px outset #bbb;background:linear-gradient(#3b3bb0,#121260);color:#fff;overflow:hidden}
.ring{display:flex;flex-wrap:wrap;gap:6px}
.badge-code{width:100%;font:12px/1.35 ui-monospace,"Courier New",monospace;padding:6px;border:1px solid #999;background:#fff;color:#222;resize:vertical}
.sticker{display:flex;justify-content:var(--j,center)}
.sticker svg,.sticker img{display:block;image-rendering:pixelated}
.size-s svg,.size-s img{width:40px;height:40px}.size-m svg,.size-m img{width:72px;height:72px}.size-l svg,.size-l img{width:120px;height:120px}
.sticker img{object-fit:contain;height:auto}
.motion-bob svg,.motion-bob img{animation:li-bob 2.4s ease-in-out infinite}
.motion-spin svg,.motion-spin img{animation:li-spin 6s linear infinite}
.motion-blink svg,.motion-blink img{animation:li-blink 1.2s steps(2,end) infinite}
@keyframes li-bob{50%{transform:translateY(-6px)}}
@keyframes li-spin{to{transform:rotate(360deg)}}
@keyframes li-blink{50%{opacity:.25}}
.construction{display:flex;flex-wrap:wrap;max-width:100%;align-items:center;justify-content:center;gap:8px;padding:8px;background:repeating-linear-gradient(-45deg,#ffd400 0 12px,#1a1a1a 12px 24px);color:#1a1a1a;font:700 .85em/1.2 Verdana,Tahoma,sans-serif;text-transform:uppercase;text-align:center}
.construction span{background:#ffd400;padding:4px 8px;border:2px solid #1a1a1a;max-width:100%;overflow-wrap:anywhere;word-break:normal;font-size:clamp(10px,2.6vw,13px);text-align:center}
@media (max-width:640px){.construction svg{display:none}}
.construction svg{width:30px;height:30px;flex:none}
.ghost-home{display:grid;place-items:center;min-height:96px;position:relative;overflow:visible;z-index:3}
.px-boo{width:64px;height:64px;animation:li-bob 3s ease-in-out infinite}
figure{margin:0}
figure img{display:block;width:100%;height:auto;border-radius:var(--radius)}
figcaption{font-size:.85em;opacity:.8;margin-top:6px}
.post{background:var(--panel);color:var(--panel-fg);padding:20px;border:var(--bw) var(--bs) var(--bc);border-radius:var(--radius);box-shadow:var(--shadow)}
.post h1{font-family:var(--hfont);margin:0 0 4px;line-height:1.15}
.post article img{max-width:100%;border-radius:var(--radius)}
.post figure{margin:16px 0}
.fields{display:grid;grid-template-columns:max-content 1fr;gap:2px 14px;margin:8px 0 14px;font-size:.92em}.fields dt{opacity:.7}.fields dd{margin:0;font-weight:600}
.tags{margin-top:16px;font-size:.9em;opacity:.8}.tags span{margin-right:8px}.gift-letter{margin:12px 0}.gift-letter svg{max-width:100%;height:auto;display:block;box-shadow:0 6px 18px rgba(0,0,0,.18)}
.kind{text-transform:uppercase;letter-spacing:.06em;font-size:.8em}
.back{margin:0 0 12px}
.back a{color:var(--link)}
.video{position:relative;aspect-ratio:16/9}
.video iframe{position:absolute;inset:0;width:100%;height:100%;border:0}
.site-footer{margin-top:28px;color:var(--muted);font-size:.9em;text-align:center}
.webring a{margin:0 6px}
@media (max-width:640px){.page-grid{--cols:2!important;gap:12px}.wrap{padding:14px 12px 28px}.about-photo{width:42%}}
@media (prefers-reduced-motion:reduce){.welcome-banner span{animation:none;padding-left:0}.motion-bob svg,.motion-bob img,.motion-spin svg,.motion-spin img,.motion-blink svg,.motion-blink img,.px-boo{animation:none}}
`

/** Component looks. Each sets its own readable foreground for its own background. */
const LOOKS = `.look-panel{--muted:color-mix(in srgb,var(--panel-fg) 62%,var(--panel));--link:var(--accent);background:var(--panel);color:var(--panel-fg);padding:14px;border:var(--bw) var(--bs) var(--bc);border-radius:var(--radius);box-shadow:var(--shadow)}
.look-panel a{color:var(--accent)}
.look-plain{padding:4px 2px;background:transparent}
.look-note{--muted:#6b5f3a;--link:#8a3b1f;background:#fff4a3;color:#3a3220;padding:14px 14px 16px;box-shadow:2px 5px 10px rgba(60,45,10,.25);border-radius:2px}
.look-note{background:linear-gradient(145deg,#fff6c6,#f5de95);border-bottom:1px solid #cbb77c}
.look-polaroid .gallery figure{margin:0;padding:5px 5px 12px;background:#fffdf8;box-shadow:0 2px 4px #43342535}
.look-letter .entry-title{font-family:var(--hfont);font-size:1.12em}
.look-letter .entries li{padding-block:12px}
.look-window>h2{display:flex;align-items:center;gap:.55em}
.look-window>h2::before{content:"";width:.72em;height:.72em;border:1px solid currentColor;box-shadow:inset 0 2px currentColor;flex:none}
.look-note a{color:#8a3b1f}
.look-polaroid{--muted:#6f655a;--link:#8a3b1f;background:#fffdf8;color:#2b2622;padding:10px 10px 22px;box-shadow:0 6px 14px rgba(0,0,0,.22);border-radius:2px}
.look-polaroid a{color:#8a3b1f}
.look-tape{--muted:color-mix(in srgb,var(--panel-fg) 62%,var(--panel));--link:var(--accent);position:relative;background:var(--panel);color:var(--panel-fg);padding:20px 14px 14px;box-shadow:0 4px 12px rgba(60,40,20,.18);border-radius:2px}
.look-tape::before{content:"";position:absolute;top:-10px;left:50%;width:96px;height:22px;margin-left:-48px;background:rgba(255,226,150,.75);box-shadow:0 1px 2px rgba(0,0,0,.12);transform:rotate(-3deg)}
.look-tape a{color:var(--accent)}
.look-window{--muted:#4a4a4a;--link:#0000ee;background:#c0c0c0;color:#111;padding:0 0 10px;border:3px outset #f4f4f4;box-shadow:var(--shadow)}
.look-window>h2{margin:0 0 8px;padding:4px 8px;background:linear-gradient(90deg,#0a1a8a,#3a7bd5);color:#fff;font:700 .95em/1.3 Verdana,Tahoma,sans-serif}
.look-window>:not(h2){margin-left:10px;margin-right:10px}
.look-window>:first-child:not(h2){margin-top:10px}
.look-window a{color:#0000ee}
.look-window a:visited{color:#551a8b}
.look-letter{--muted:#5e5a6a;--link:#9a3324;background:repeating-linear-gradient(#fffdf5 0 25px,#d6e4f0 25px 26px);color:#2b2a33;padding:16px 16px 16px 40px;border-left:2px solid #f2a7a7;box-shadow:0 5px 14px rgba(0,0,0,.15);background-clip:padding-box}
.look-letter a{color:#9a3324}
.look-note.t-sticker,.look-plain.t-sticker{background:transparent;box-shadow:none}
`

const DIVIDER_CSS = `.divider{height:16px;width:100%}
${(['line', 'dots', 'stars', 'hearts', 'zigzag', 'flowers', 'rainbow'] as DividerId[]).map(dividerRule).join('\n')}
`

function dividerRule(p: DividerId): string {
  switch (p) {
    case 'line':
      return '.dv-line{height:1px;background:var(--accent);opacity:.6;margin:8px 0}'
    case 'dots':
      return '.dv-dots{background:radial-gradient(circle,var(--accent) 2.5px,transparent 3px) 0 50%/16px 16px repeat-x}'
    case 'stars':
      return `.dv-stars{height:18px;background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='24' height='18'%3E%3Cpath fill='%23ffd23f' stroke='%232b2140' stroke-width='.8' d='M12 2l2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5L4.8 7.3l5-.7z'/%3E%3C/svg%3E") 0 0/24px 18px repeat-x}`
    case 'hearts':
      return `.dv-hearts{background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='22' height='16'%3E%3Cpath fill='%23ff4f7b' d='M11 14S3 9.5 3 5.5C3 3 5 1.5 7 1.5c1.7 0 3 1 4 2.4 1-1.4 2.3-2.4 4-2.4 2 0 4 1.5 4 4 0 4-8 8.5-8 8.5z'/%3E%3C/svg%3E") 0 0/22px 16px repeat-x}`
    case 'zigzag':
      return '.dv-zigzag{height:12px;background:linear-gradient(135deg,var(--accent) 25%,transparent 25%) -6px 0/12px 12px,linear-gradient(225deg,var(--accent) 25%,transparent 25%) -6px 0/12px 12px;opacity:.85}'
    case 'flowers':
      return `.dv-flowers{height:20px;background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='40' height='20'%3E%3Cg fill='%23ff8fb1'%3E%3Ccircle cx='10' cy='6' r='3'/%3E%3Ccircle cx='14' cy='10' r='3'/%3E%3Ccircle cx='10' cy='14' r='3'/%3E%3Ccircle cx='6' cy='10' r='3'/%3E%3C/g%3E%3Ccircle cx='10' cy='10' r='2.2' fill='%23ffd23f'/%3E%3Cpath d='M22 10h14' stroke='%234caf50' stroke-width='2' stroke-dasharray='3 3'/%3E%3C/svg%3E") 0 0/40px 20px repeat-x}`
    case 'rainbow':
      return '.dv-rainbow{height:8px;background:linear-gradient(90deg,#ff3b3b,#ff9f1a,#ffe11a,#3bd16f,#2f8cff,#8a4dff,#ff3bd1);border-radius:4px}'
  }
}

/** The website ghost (ghost.js) reuses these classes. */
const GHOST_CSS = `.ghost-wrap{position:relative;display:inline-block}
.ghost-floating{position:fixed;right:16px;bottom:16px;z-index:10000}
.ghost{display:block;width:60px;height:68px;padding:0;border:0;background:transparent;cursor:pointer;-webkit-tap-highlight-color:transparent}
.ghost:focus-visible{outline:3px solid var(--accent);outline-offset:4px;border-radius:30px}
.ghost svg{width:100%;height:100%;overflow:visible;filter:drop-shadow(0 4px 6px rgba(0,0,0,.25))}
.g-body{stroke:#2b2140;stroke-width:2}
.ghost-white .g-body{fill:#fbfbff}.ghost-mint .g-body{fill:#c9f2df}.ghost-peach .g-body{fill:#ffd9c4}.ghost-lilac .g-body{fill:#e3d6ff}
.g-eyes-open,.g-mouth{fill:#2b2140}
.g-eyes-closed{display:none;fill:none;stroke:#2b2140;stroke-width:2.4;stroke-linecap:round}
.g-z{opacity:0;fill:#2b2140;font:700 14px/1 system-ui,sans-serif}
[data-state=idle] .ghost{animation:ghost-float 4s ease-in-out infinite}
[data-state=sleep] .ghost{animation:ghost-float 7s ease-in-out infinite}
[data-state=sleep] .g-eyes-open,[data-state=sleep] .g-mouth{display:none}
[data-state=sleep] .g-eyes-closed{display:inline}
[data-state=sleep] .g-z{animation:ghost-z 2.4s ease-in-out infinite}
[data-state=react] .ghost{animation:ghost-jump .7s ease-out 2}
[data-state=guide] .ghost{transform:scale(1.06)}
.ghost-bubble{position:absolute;bottom:calc(100% + 10px);left:50%;margin-left:-110px;width:220px;background:#fffdf7;color:#2b2622;border:1px solid #d9cdb8;border-radius:14px;padding:10px 12px;font:15px/1.4 system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.2);z-index:30;text-align:left}
.ghost-bubble a{color:#a8473a}
.ghost-floating .ghost-bubble{left:auto;right:0;margin-left:0}
.ghost-below .ghost-bubble{bottom:auto;top:calc(100% + 10px)}
.ghost-bubble p{margin:0 0 6px}
.ghost-bubble ul{margin:0;padding-left:1.1em;list-style:disc}
.ghost-bubble li{margin:4px 0}
.ghost-bubble a{display:inline-block;padding:2px 0}
@keyframes ghost-float{0%,100%{transform:translate(0,0)}25%{transform:translate(3px,-5px)}50%{transform:translate(0,-8px)}75%{transform:translate(-3px,-4px)}}
@keyframes ghost-jump{0%,100%{transform:translateY(0)}40%{transform:translateY(-18px)}}
@keyframes ghost-z{0%{opacity:0;transform:translate(0,4px)}50%{opacity:1}100%{opacity:0;transform:translate(6px,-8px)}}
@media (prefers-reduced-motion:reduce){.ghost,.g-z{animation:none!important}[data-state=sleep] .g-z{opacity:1}}
`

function widgetRules(d: SiteDesign): string {
  const wide: string[] = []
  const phone: string[] = []
  const desk: string[] = []
  for (const page of d.pages) {
    const items = pageWidgets(d, page.id)
    const boxes = page.free ? freeBoxes(d, page.id) : undefined
    // Phones get the grid, in the order the owner sees on the canvas: top to bottom, then left to right.
    const phoneRank = page.free ? new Map(freeReadingOrder(d, page.id).map((w, i) => [w.id, i])) : undefined
    if (page.free) desk.push(`[data-page="${page.id}"]{position:relative;display:block;min-height:${freeCanvasHeight(d, page.id)}px}`)
    for (const [index, w] of items.entries()) {
      const sel = `.w-${w.id}`
      const span = Math.min(w.layout.span, page.columns)
      const decl = [`grid-column:span ${span}`]
      if (w.layout.layer || w.layout.offsetX || w.layout.offsetY) desk.push(`${sel}{position:relative;left:${w.layout.offsetX ?? 0}px;top:${w.layout.offsetY ?? 0}px;z-index:${w.layout.layer ?? 0}}`)
      if (boxes) {
        const b = boxes.get(w.id)!
        // Free page: the widget's own tilt is added to its rotation so neither is lost.
        const turn = Math.round((b.angle + w.style.tilt * 0.8) * 100) / 100
        desk.push(
          `[data-page="${page.id}"] ${sel}{position:absolute;box-sizing:border-box;left:${b.x}%;top:${b.y}px;width:${b.w}%;height:${b.h}px;overflow:auto;z-index:${freeZIndex(b.layer, index)};transform:rotate(${turn}deg)}`,
        )
      }
      if (w.style.bg) decl.push(`background:${w.style.bg}`)
      if (w.style.fg) decl.push(`color:${w.style.fg}`)
      if (w.style.tilt) decl.push(`transform:rotate(${w.style.tilt * 0.8}deg)`)
      if (w.layout.align !== 'left') decl.push(`text-align:${w.layout.align}`, `--j:${w.layout.align === 'center' ? 'center' : 'flex-end'}`)
      else decl.push('--j:flex-start')
      wide.push(`${sel}{${decl.join(';')}}`)
      if (w.style.fg) wide.push(`${sel} a,${sel} h2{color:inherit}`)
      if (w.layout.mobile === 'hide') phone.push(`${sel}{display:none}`)
      else phone.push(`${sel}{grid-column:span ${w.layout.mobile === 'half' ? 1 : 2}${phoneRank ? `;order:${phoneRank.get(w.id)}` : ''}}`)
      if (w.layout.desktop === 'hide') desk.push(`${sel}{display:none}`)
    }
  }
  return [
    wide.join('\n'),
    phone.length ? `@media (max-width:640px){${phone.join('')}}` : '',
    desk.length ? `@media (min-width:641px){${desk.join('')}}` : '',
  ].join('\n')
}
