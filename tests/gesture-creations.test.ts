import { describe, expect, it } from 'vitest'
import { publicProjection } from '../src/core/privacy.ts'
import { MEMORY_KINDS, KIND_GROUPS, freeSlotsFor, roomIssues } from '../src/core/room.ts'
import { parseProject, type Project } from '../src/core/schema.ts'
import { createProject, setPostObject, setVisibility } from '../src/editor/commands.ts'
import type { Ctx } from '../src/editor/ui/common.tsx'
import { saveCreation } from '../src/gesture/creations.ts'

/** A project held in a variable, with the same apply/toast contract the editor gives its sheets. */
function fakeCtx() {
  const state = { project: createProject({ title: 'Home', slug: 'home', style: 'blank', ghostName: 'Boo', ghostColor: 'white' }), toasts: [] as string[] }
  const ctx: Ctx = {
    get project() { return state.project },
    apply: (cmd) => {
      try {
        const next = cmd(state.project)
        const parsed = parseProject(next)
        if (!parsed.ok) return parsed
        state.project = parsed.value
        return { ok: true, value: parsed.value }
      } catch (e) {
        return { ok: false, reason: (e as Error).message }
      }
    },
    replace: (p: Project) => ({ ok: true, value: (state.project = p) }),
    toast: (m) => { state.toasts.push(m) },
  }
  return { ctx, state }
}
const png = () => new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3])], { type: 'image/png' })

describe('saving a creation', () => {
  it('is a private photo post with one image asset and the creation tags', async () => {
    const { ctx, state } = fakeCtx()
    const r = await saveCreation(ctx, { blob: png(), title: 'The foggy window', tags: ['fog'] })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    const post = state.project.posts.find((p) => p.id === r.postId)!
    expect(post.visibility).toBe('private')
    expect(post.kind).toBe('photo')
    expect(post.tags).toEqual(['creation', 'fog'])
    expect(post.imageIds).toEqual([r.assetId])
    const asset = state.project.assets.find((a) => a.id === r.assetId)!
    expect(asset.mime).toBe('image/png')
    expect(asset.data.byteLength).toBe(11)
  })

  it('stays out of everything visitors get until the owner publishes it by a separate command', async () => {
    const { ctx, state } = fakeCtx()
    const r = await saveCreation(ctx, { blob: png(), title: 'A heart', tags: ['heart'] })
    if (!r.ok) throw new Error('not saved')
    let pub = publicProjection(state.project)
    expect(pub.posts.some((p) => p.id === r.postId)).toBe(false)
    expect(pub.assets.some((a) => a.id === r.assetId)).toBe(false)
    expect(ctx.apply(setVisibility(r.postId, 'public')).ok).toBe(true)
    pub = publicProjection(state.project)
    expect(pub.posts.some((p) => p.id === r.postId)).toBe(true)
  })

  it('refuses an empty picture or a type that is not an image, and says so', async () => {
    const { ctx, state } = fakeCtx()
    expect((await saveCreation(ctx, { blob: new Blob([], { type: 'image/png' }), title: 'x', tags: [] })).ok).toBe(false)
    expect((await saveCreation(ctx, { blob: new Blob(['hi'], { type: 'text/plain' }), title: 'x', tags: [] })).ok).toBe(false)
    expect(state.project.posts).toHaveLength(0)
    expect(state.toasts).toHaveLength(2)
  })

  it('keeps the title within what a post allows', async () => {
    const { ctx, state } = fakeCtx()
    const r = await saveCreation(ctx, { blob: png(), title: 'x'.repeat(300), tags: [] })
    expect(r.ok).toBe(true)
    expect(state.project.posts[0]!.title.length).toBeLessThanOrEqual(80)
  })
})

describe("the 'heart' memory object", () => {
  it('is a known kind that sits on shelf, desk or sill, never on the wall', () => {
    expect(MEMORY_KINDS).toContain('heart')
    expect(KIND_GROUPS.heart).toEqual(['shelf', 'desk', 'sill'])
  })

  it('can be placed for a kept heart, appears on a non-wall slot, passes the project schema validation (the fake apply parses every change), and is private to the owner', async () => {
    const { ctx, state } = fakeCtx()
    const r = await saveCreation(ctx, { blob: png(), title: 'A heart', tags: ['heart'] })
    if (!r.ok) throw new Error('not saved')
    expect(ctx.apply(setPostObject(r.postId, 'heart', 'h1')).ok).toBe(true)
    const m = state.project.room.memory.find((x) => x.id === 'h1')!
    expect(m.kind).toBe('heart')
    expect(m.slot).toMatch(/^(shelf|desk|sill)-/)
    expect(roomIssues(state.project.room)).toEqual([])
    expect(publicProjection(state.project).room.memory.some((x) => x.id === 'h1')).toBe(false)
  })

  it('says so when the room has no free spot for it', async () => {
    const { ctx, state } = fakeCtx()
    const ids: string[] = []
    for (let i = 0; i < 12; i++) {
      const r = await saveCreation(ctx, { blob: png(), title: 'A heart ' + i, tags: ['heart'] })
      if (!r.ok) throw new Error('not saved')
      ids.push(r.postId)
    }
    let placed = 0, refused = ''
    for (const [i, id] of ids.entries()) {
      const res = ctx.apply(setPostObject(id, 'heart', 'h' + i))
      if (res.ok) placed++; else refused = res.reason
    }
    expect(placed).toBe(freeSlotsFor({ ...state.project.room, memory: [] }, 'heart').length)
    expect(refused).toMatch(/free spot/i)
  })

  it('a kept postcard can be hung on the wall as the existing postcard object', async () => {
    const { ctx, state } = fakeCtx()
    const r = await saveCreation(ctx, { blob: png(), title: 'Postcard', tags: ['postcard', 'heart'] })
    if (!r.ok) throw new Error('not saved')
    expect(state.project.posts[0]!.tags).toEqual(['creation', 'postcard', 'heart'])
    expect(ctx.apply(setPostObject(r.postId, 'postcard', 'pc1')).ok).toBe(true)
    expect(state.project.room.memory.find((x) => x.id === 'pc1')!.slot).toMatch(/^wall-/)
  })
})
