import { unzipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { createBackup, restoreBackup } from '../src/core/backup.ts'
import { exportSite } from '../src/core/exportZip.ts'
import { generateFeed } from '../src/core/rss.ts'
import { publicProjection } from '../src/core/privacy.ts'
import { parseProject, type Project } from '../src/core/schema.ts'
import { toStored } from '../src/core/storage.ts'
import { addPost, collectFind, createProject, growthHomeId, plantSeed, removePlant, setPostObject, setVisibility, touchGrowthSeen } from '../src/editor/commands.ts'
import { findFor, FINDS, localDate } from '../src/growth/finds.ts'
import { MAX_FINDS, MAX_PLANTS } from '../src/growth/schema.ts'

const NOW = new Date(2026, 5, 3, 10, 30, 0)
const NOW_ISO = NOW.toISOString()
const D = 86_400_000
const base = (): Project => createProject({ title: 'Moon', slug: 'moon', style: 'blank', ghostName: 'Boo', ghostColor: 'white' })
const text = (b: Uint8Array) => new TextDecoder().decode(b)

describe('commands: plantSeed / removePlant', () => {
  it('plants a seed at the given real moment, with an optional trimmed name', () => {
    const p = plantSeed('p1', 'sunflower', NOW_ISO, '  Zanzibar ')(base())
    expect(p.privateHome?.growth?.plants).toEqual([{ id: 'p1', species: 'sunflower', plantedAt: NOW_ISO, name: 'Zanzibar' }])
    expect(parseProject(JSON.parse(JSON.stringify(p))).ok).toBe(true)
  })
  it('is idempotent for the same id and does not touch the rest of privateHome', () => {
    const p0 = { ...base(), privateHome: { sign: 'HOME', lampsOn: false } }
    const p1 = plantSeed('p1', 'daisy', NOW_ISO)(p0)
    const p2 = plantSeed('p1', 'poppy', new Date(NOW.getTime() + D).toISOString())(p1)
    expect(p2).toBe(p1)
    expect(p1.privateHome).toMatchObject({ sign: 'HOME', lampsOn: false })
  })
  it('validates its input', () => {
    expect(() => plantSeed('Bad Id', 'daisy', NOW_ISO)(base())).toThrow(/valid id/)
    expect(() => plantSeed('p1', '  ', NOW_ISO)(base())).toThrow(/kind of plant/)
    expect(() => plantSeed('p1', 'x'.repeat(25), NOW_ISO)(base())).toThrow(/kind of plant/)
    expect(() => plantSeed('p1', 'daisy', 'yesterday')(base())).toThrow(/valid time/)
    expect(() => plantSeed('p1', 'daisy', '2026-02-30T00:00:00.000Z')(base())).toThrow(/valid time/)
    expect(() => plantSeed('p1', 'daisy', NOW_ISO, 'n'.repeat(41))(base())).toThrow(/too long/)
  })
  it('stops at the garden limit', () => {
    let p = base()
    for (let i = 0; i < MAX_PLANTS; i++) p = plantSeed('p' + i, 'daisy', NOW_ISO)(p)
    expect(() => plantSeed('extra', 'daisy', NOW_ISO)(p)).toThrow(/full/)
    expect(parseProject(JSON.parse(JSON.stringify(p))).ok).toBe(true)
  })
  it('removes a plant, and removing one that is not there changes nothing', () => {
    const p1 = plantSeed('p2', 'daisy', NOW_ISO)(plantSeed('p1', 'daisy', NOW_ISO)(base()))
    expect(removePlant('p1')(p1).privateHome?.growth?.plants.map((x) => x.id)).toEqual(['p2'])
    expect(removePlant('nope')(p1)).toBe(p1)
    expect(removePlant('p1')(base())).toEqual(base())
  })
})

describe('commands: collectFind', () => {
  const today = localDate(NOW.getTime())
  const item = () => findFor(today, growthHomeId(base()))!
  it('makes one ordinary private collection entry, tagged find, and records the date', () => {
    const p = collectFind(today, item().id, 'f1', NOW_ISO)(base())
    const post = p.posts.find((x) => x.id === 'f1')!
    expect(post).toMatchObject({ kind: 'collection', visibility: 'private', title: item().en, body: item().flavourEn, tags: ['find'], imageIds: [] })
    expect(p.privateHome?.growth?.finds).toEqual([{ date: today, itemId: item().id, postId: 'f1' }])
    expect(parseProject(JSON.parse(JSON.stringify(p))).ok).toBe(true)
  })
  it('uses the Chinese name and line in a Chinese home', () => {
    const zh = { ...base(), site: { ...base().site, lang: 'zh' as const } }
    const p = collectFind(today, item().id, 'f1', NOW_ISO)(zh)
    expect(p.posts[0]).toMatchObject({ title: item().zh, body: item().flavourZh })
  })
  it('keeping the same date again changes nothing (no second entry)', () => {
    const p1 = collectFind(today, item().id, 'f1', NOW_ISO)(base())
    expect(collectFind(today, item().id, 'f2', NOW_ISO)(p1)).toBe(p1)
    expect(p1.posts).toHaveLength(1)
  })
  it('refuses another date (no catch-up), the wrong item, and bad ids', () => {
    const yesterday = localDate(NOW.getTime() - D)
    expect(() => collectFind(yesterday, findFor(yesterday, growthHomeId(base()))!.id, 'f1', NOW_ISO)(base())).toThrow(/Only today/)
    const wrong = FINDS.find((f) => f.id !== item().id)!
    expect(() => collectFind(today, wrong.id, 'f1', NOW_ISO)(base())).toThrow(/not the find/)
    expect(() => collectFind(today, item().id, 'Bad Id', NOW_ISO)(base())).toThrow(/valid id/)
    expect(() => collectFind(today, item().id, 'f1', 'soon')(base())).toThrow(/valid time/)
    const withPost = addPost({ id: 'f1', createdAt: NOW_ISO, title: 'x', body: '', imageIds: [] })(base())
    expect(() => collectFind(today, item().id, 'f1', NOW_ISO)(withPost)).toThrow(/Duplicate/)
  })
  it('the find can then be placed in the room with the existing setPostObject, as the item\u2019s own kind', () => {
    const p1 = collectFind(today, item().id, 'f1', NOW_ISO)(base())
    const p2 = setPostObject('f1', item().kind, 'm-f1')(p1)
    expect(p2.room.memory.find((m) => m.postId === 'f1')).toMatchObject({ id: 'm-f1', kind: item().kind })
    expect(parseProject(JSON.parse(JSON.stringify(p2))).ok).toBe(true)
  })
  it('keeps at most MAX_FINDS records, dropping the oldest', () => {
    let p = base()
    const g = { plants: [], finds: Array.from({ length: MAX_FINDS }, (_, i) => ({ date: `2020-01-${String((i % 28) + 1).padStart(2, '0')}`, itemId: 'feather', postId: 'old' + i })) }
    p = { ...p, privateHome: { growth: g } }
    const next = collectFind(today, item().id, 'f1', NOW_ISO)(p)
    expect(next.privateHome!.growth!.finds).toHaveLength(MAX_FINDS)
    expect(next.privateHome!.growth!.finds.at(-1)!.postId).toBe('f1')
    expect(next.privateHome!.growth!.finds[0]!.postId).toBe('old1')
  })
})

describe('commands: touchGrowthSeen', () => {
  it('does nothing in a home without a garden, so old saves stay byte-for-byte unchanged', () => {
    const p = base()
    expect(touchGrowthSeen(NOW_ISO)(p)).toBe(p)
  })
  it('records the visit, never moves backwards, and ignores bad times', () => {
    const p1 = touchGrowthSeen(NOW_ISO)(plantSeed('p1', 'daisy', NOW_ISO)(base()))
    expect(p1.privateHome?.growth?.lastSeen).toBe(NOW_ISO)
    const earlier = new Date(NOW.getTime() - D).toISOString()
    expect(touchGrowthSeen(earlier)(p1)).toBe(p1)
    expect(touchGrowthSeen('nope')(p1)).toBe(p1)
    const later = new Date(NOW.getTime() + D).toISOString()
    expect(touchGrowthSeen(later)(p1).privateHome?.growth?.lastSeen).toBe(later)
  })
})

describe('saved data', () => {
  const grown = (): Project => {
    let p = plantSeed('p1', 'sunflower', NOW_ISO, 'Zanzibar')(base())
    p = collectFind(localDate(NOW.getTime()), findFor(localDate(NOW.getTime()), growthHomeId(p))!.id, 'f1', NOW_ISO)(p)
    return touchGrowthSeen(NOW_ISO)(p)
  }
  it('old saves (no growth, with or without privateHome) load unchanged and gain no field', () => {
    const plain = JSON.parse(JSON.stringify(base()))
    const a = parseProject(plain)
    expect(a.ok && a.value.privateHome).toBeUndefined()
    const withHome = JSON.parse(JSON.stringify({ ...base(), privateHome: { sign: 'OLD', lampsOn: true, keeps: [{ id: 'k1', kind: 'firefly', place: 'hill', at: 'x' }] } }))
    const b = parseProject(withHome)
    expect(b.ok).toBe(true)
    if (b.ok) {
      expect(b.value.privateHome).toEqual(withHome.privateHome)
      expect('growth' in (b.value.privateHome ?? {})).toBe(false)
    }
  })
  it('round-trips through JSON and the stored form', () => {
    const p = grown()
    const r = parseProject(JSON.parse(JSON.stringify(p)))
    expect(r.ok && r.value.privateHome?.growth).toEqual(p.privateHome?.growth)
    expect(toStored(p).stored.privateHome?.growth).toEqual(p.privateHome?.growth)
  })
  it('the owner\u2019s private backup keeps the garden', () => {
    const p = grown()
    const r = restoreBackup(createBackup(p))
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.value.privateHome?.growth).toEqual(p.privateHome?.growth)
  })
  it('rejects values outside the limits', () => {
    const j = (g: unknown) => parseProject(JSON.parse(JSON.stringify({ ...base(), privateHome: { growth: g } }))).ok
    const plant = (i: number) => ({ id: 'p' + i, species: 'daisy', plantedAt: NOW_ISO })
    expect(j({ plants: Array.from({ length: MAX_PLANTS }, (_, i) => plant(i)), finds: [] })).toBe(true)
    expect(j({ plants: Array.from({ length: MAX_PLANTS + 1 }, (_, i) => plant(i)), finds: [] })).toBe(false)
    const find = (i: number) => ({ date: '2026-01-01', itemId: 'feather', postId: 'p' + i })
    expect(j({ plants: [], finds: Array.from({ length: MAX_FINDS }, (_, i) => find(i)) })).toBe(true)
    expect(j({ plants: [], finds: Array.from({ length: MAX_FINDS + 1 }, (_, i) => find(i)) })).toBe(false)
    expect(j({ plants: [{ id: 'p1', species: 'daisy', plantedAt: 'last tuesday' }], finds: [] })).toBe(false)
    expect(j({ plants: [{ id: 'p1', species: '', plantedAt: NOW_ISO }], finds: [] })).toBe(false)
    expect(j({ plants: [], finds: [{ date: 'today', itemId: 'feather', postId: 'p' }] })).toBe(false)
    expect(j({ plants: [], finds: [], lastSeen: 'recently' })).toBe(false)
  })
})

describe('growth is private: it is not in the public projection, the site export, site.json or the feed', () => {
  const SECRETS = ['Zanzibar', 'plantedAt', 'lastSeen', '"growth"', 'sunflower', 'smooth grey stone', 'Smooth stone', 'Seed pod', 'Feather', 'Sea glass']
  const withPublicPost = (): Project => {
    let p = plantSeed('p1', 'sunflower', NOW_ISO, 'Zanzibar')(base())
    const item = FINDS[0]!
    // Force a find record for a known item, independent of today's date, to make the text easy to search for.
    p = { ...p, privateHome: { ...p.privateHome, growth: { ...p.privateHome!.growth!, finds: [{ date: '2026-06-03', itemId: item.id, postId: 'f1' }], lastSeen: NOW_ISO } } }
    p = addPost({ id: 'f1', createdAt: NOW_ISO, title: item.en, body: item.flavourEn, imageIds: [], kind: 'collection', tags: ['find'] })(p)
    p = addPost({ id: 'pub1', createdAt: NOW_ISO, title: 'Hello world', body: 'A public note', imageIds: [] })(p)
    return setVisibility('pub1', 'public')(p)
  }
  it('control: the unfiltered stored project does contain every secret, so the checks below can fail', () => {
    const s = JSON.stringify(toStored(withPublicPost()).stored)
    for (const secret of ['Zanzibar', 'plantedAt', 'lastSeen', '"growth"', 'sunflower', 'Smooth stone']) expect(s).toContain(secret)
  })
  it('publicProjection drops privateHome (and so growth) entirely', () => {
    const pub = publicProjection(withPublicPost())
    expect(pub.privateHome).toBeUndefined()
    const s = JSON.stringify(pub)
    for (const secret of SECRETS) expect(s).not.toContain(secret)
    expect(pub.posts.map((x) => x.id)).toEqual(['pub1'])
  })
  it('the exported website has no growth data in any file', () => {
    const files = unzipSync(exportSite(withPublicPost()))
    expect(Object.keys(files)).toContain('site.json')
    expect(Object.keys(files)).toContain('feed.xml')
    const cleanFiles = unzipSync(exportSite(base()))
    for (const [path, bytes] of Object.entries(files)) {
      if (path === 'room.js') {
        // The runtime includes the shared plant catalog. Its bytes must be independent of private plantings.
        expect(Buffer.from(bytes).equals(Buffer.from(cleanFiles[path]!))).toBe(true)
        continue
      }
      const s = text(bytes)
      for (const secret of SECRETS) {
        if (s.includes(secret)) throw new Error(`${path} contains ${secret}`)
      }
    }
    expect(JSON.parse(text(files['site.json']!)).privateHome).toBeUndefined()
    expect(text(files['feed.xml']!)).toContain('Hello world')
  })
  it('the feed built from the projection has no growth text', () => {
    const feed = generateFeed(publicProjection(withPublicPost()), 'https://example.test/')
    for (const secret of SECRETS) expect(feed).not.toContain(secret)
  })
  it('the same home\u2019s private backup does keep it (it is the owner\u2019s own copy)', () => {
    const zip = unzipSync(createBackup(withPublicPost()))
    expect(text(zip['backup.json']!)).toContain('Zanzibar')
  })
  it('if the owner makes a kept find public, only that entry travels: still no garden fields', () => {
    const p = setVisibility('f1', 'public')(withPublicPost())
    const files = unzipSync(exportSite(p))
    const json = text(files['site.json']!)
    expect(json).toContain('Smooth stone')
    for (const secret of ['Zanzibar', 'plantedAt', 'lastSeen', '"growth"']) expect(json).not.toContain(secret)
  })
})
