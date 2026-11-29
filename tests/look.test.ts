import { describe, expect, it } from 'vitest'
import { choosePerson, lookOf, nextPerson, PERSON_NAME, presenceLook } from '../src/core/look.ts'
import { publicProjection } from '../src/core/privacy.ts'
import { PEOPLE, parseProject, type Project } from '../src/core/schema.ts'
import { createProject } from '../src/editor/commands.ts'

const base = (): Project => createProject({ title: 'T', slug: 't', style: 'blank', ghostName: 'Boo', ghostColor: 'white' })
const withHome = (privateHome: Project['privateHome']): Project => ({ ...base(), privateHome })

describe('who the owner looks like', () => {
  it('a home made before the mirror keeps its two people: warm is hooded, cool is the scholar', () => {
    expect(lookOf(withHome({ outfit: 'warm' }))).toEqual({ visible: true, person: 'hooded' })
    expect(lookOf(withHome({ outfit: 'cool' }))).toEqual({ visible: true, person: 'mage' })
    expect(lookOf(base())).toEqual({ visible: true, person: 'hooded' })
  })
  it('room only still means nobody is drawn, even if a person was chosen earlier', () => {
    expect(lookOf(withHome({ outfit: 'hidden', person: 'knight' })).visible).toBe(false)
  })
  it('a person chosen at the mirror wins over the old outfit', () => {
    expect(lookOf(withHome({ outfit: 'warm', person: 'barbarian' })).person).toBe('barbarian')
  })
  it('stepping through the choices wraps both ways and visits everyone', () => {
    const seen = new Set<string>()
    let cur: (typeof PEOPLE)[number] = PEOPLE[0]!
    for (let i = 0; i < PEOPLE.length; i++) { seen.add(cur); cur = nextPerson(cur, 1) }
    expect(seen.size).toBe(PEOPLE.length)
    expect(cur).toBe(PEOPLE[0])
    expect(nextPerson(PEOPLE[0]!, -1)).toBe(PEOPLE[PEOPLE.length - 1])
  })
  it('everyone has a name in both languages and a line about them', () => {
    for (const k of PEOPLE) { const n = PERSON_NAME[k]; expect(n.en && n.zh && n.blurb.en && n.blurb.zh).toBeTruthy() }
  })
  it('choosing keeps the rest of the private home, and the project still validates', () => {
    const p = choosePerson('mage')(withHome({ outfit: 'warm', lampsOn: false, wishName: 'x' }))
    expect(p.privateHome).toMatchObject({ outfit: 'warm', lampsOn: false, wishName: 'x', person: 'mage' })
    expect(parseProject(JSON.parse(JSON.stringify(p))).ok).toBe(true)
  })
  it('an unknown person in a saved project is rejected, not silently kept', () => {
    const p = JSON.parse(JSON.stringify(withHome({ person: 'hooded' })))
    p.privateHome.person = 'dragon'
    expect(parseProject(p).ok).toBe(false)
  })
  it('others on the plaza only ever see one of two colours, never which person you chose', () => {
    for (const k of PEOPLE) expect(['warm', 'cool']).toContain(presenceLook(withHome({ person: k })))
  })
  it('the choice is private: it is not in the public projection', () => {
    const pub = publicProjection(choosePerson('knight')(base()))
    expect(pub.privateHome).toBeUndefined()
    expect(JSON.stringify(pub)).not.toContain('knight')
  })
})
