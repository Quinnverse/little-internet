import { IMAGE_MIMES, type ImageMime } from '../core/schema.ts'
import { TAG_PATTERN, type PostKind } from '../core/archive.ts'
import { addAsset, addPost, compose } from '../editor/commands.ts'
import { randomId } from '../editor/ids.ts'
import type { Ctx } from '../editor/ui/common.tsx'

/**
 * Where everything made with a gesture is kept: an ordinary private Post with one image Asset, so it shows up in the
 * album and the Journal like any photo, and can be chosen later by anything that references a Post by id. Nothing here makes
 * anything public (`addPost` always starts private); sharing is a separate, explicit action elsewhere.
 */

export type CreationTag = 'star' | 'fog' | 'heart' | 'postcard'

export type SavedCreation = { ok: true; postId: string; assetId: string; url: string; title: string } | { ok: false }

export type CreationInput = {
  blob: Blob
  title: string
  /** The first tag is always 'creation'; the others say what kind of creation it is. */
  tags: readonly string[]
  kind?: PostKind
  body?: string
  /** Shown as a toast when the creation was kept. Omit to stay quiet (the caller shows its own confirmation). */
  okMessage?: string
}

/** 'creation' first, then the given tags, de-duplicated and limited to what a tag may be. */
export function creationTags(tags: readonly string[]): string[] {
  const out: string[] = ['creation']
  for (const t of tags) if (TAG_PATTERN.test(t) && !out.includes(t)) out.push(t)
  return out
}

const mimeOf = (b: Blob): ImageMime | null => ((IMAGE_MIMES as readonly string[]).includes(b.type) ? (b.type as ImageMime) : null)

/** Keeps a made image as a private Post + Asset. The returned `url` is an object URL the caller may show and must not revoke while it is on screen. */
export async function saveCreation(ctx: Ctx, input: CreationInput): Promise<SavedCreation> {
  const mime = mimeOf(input.blob)
  if (!mime || input.blob.size === 0) {
    ctx.toast('Could not keep this: the picture was empty.', 'error')
    return { ok: false }
  }
  const postId = randomId(), assetId = randomId()
  const data = new Uint8Array(await input.blob.arrayBuffer())
  const r = ctx.apply(
    compose(
      addAsset({ id: assetId, mime, data }),
      addPost({
        id: postId,
        title: input.title.slice(0, 80),
        body: input.body ?? '',
        kind: input.kind ?? 'photo',
        tags: creationTags(input.tags),
        createdAt: new Date().toISOString(),
        imageIds: [assetId],
      }),
    ),
  )
  if (!r.ok) {
    ctx.toast(r.reason, 'error')
    return { ok: false }
  }
  if (input.okMessage) ctx.toast(input.okMessage)
  return { ok: true, postId, assetId, url: URL.createObjectURL(input.blob), title: input.title }
}

/** The canvas as a Blob. For a WebGL canvas call this in the same task as the render (the buffer is cleared after). */
export function canvasBlob(canvas: HTMLCanvasElement, type: 'image/png' | 'image/jpeg' = 'image/png', quality = 0.92): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality))
}

/**
 * A still of a live canvas, scaled to at most `maxWidth`, as a Blob. `render` is called first and the pixels are copied in the
 * same task, so a WebGL canvas does not need `preserveDrawingBuffer` (which would slow every frame for the sake of a button).
 */
export function snapshotCanvas(canvas: HTMLCanvasElement, render?: () => void, opts: { maxWidth?: number; type?: 'image/png' | 'image/jpeg'; quality?: number; crop?: readonly [number, number, number, number] } = {}): Promise<Blob | null> {
  render?.()
  const w = canvas.width, h = canvas.height
  if (!w || !h) return Promise.resolve(null)
  // A still of a place is mostly place. `crop` takes a rectangle of it in 0..1 so a kept picture is the thing you kept
  // (the sky you drew on) and not a wide dark photograph of a hill with a stripe in the middle.
  const [x0, y0, x1, y1] = opts.crop ?? [0, 0, 1, 1]
  const sw = Math.max(1, Math.round(w * (x1 - x0))), sh = Math.max(1, Math.round(h * (y1 - y0)))
  const k = Math.min(1, (opts.maxWidth ?? 1280) / sw)
  const out = document.createElement('canvas')
  out.width = Math.max(1, Math.round(sw * k))
  out.height = Math.max(1, Math.round(sh * k))
  const g = out.getContext('2d')
  if (!g) return Promise.resolve(null)
  g.drawImage(canvas, Math.round(w * x0), Math.round(h * y0), sw, sh, 0, 0, out.width, out.height)
  return canvasBlob(out, opts.type ?? 'image/jpeg', opts.quality ?? 0.9)
}
