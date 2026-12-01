import { describe, expect, it } from 'vitest'
import { parseProject, type Project } from '../src/core/schema.ts'
import { addPost, createProject, setPostObject } from '../src/editor/commands.ts'

/**
 * The pinboard's job for the loop: a picture kept from play has to be able to leave the board and hang in the room.
 * The button is two lines of UI; what is worth pinning down is that the command puts a photo on the wall, keeps the
 * second one off the first, and that the result is still a legal project.
 */
const base = (): Project => createProject({ title: 'Moon', slug: 'moon', style: 'blank', ghostName: 'Boo', ghostColor: 'white' })
const withPhoto = (id: string) => (p: Project) =>
  addPost({ id, title: 'The sky from the hill', body: '', kind: 'photo', imageIds: [], createdAt: '2026-12-01T10:00:00.000Z' })(p)

describe('a kept picture hangs in the room', () => {
  it('goes on the wall, not on a shelf', () => {
    const p = setPostObject('sky-1', 'photo', 'obj-1')(withPhoto('sky-1')(base()))
    expect(p.room.memory).toHaveLength(1)
    expect(p.room.memory[0]!.slot.startsWith('wall-')).toBe(true)
    expect(p.room.memory[0]!.postId).toBe('sky-1')
    expect(parseProject(JSON.parse(JSON.stringify(p))).ok).toBe(true)
  })

  it('a second picture takes the next wall spot instead of the first', () => {
    let p = setPostObject('sky-1', 'photo', 'obj-1')(withPhoto('sky-1')(base()))
    p = setPostObject('sky-2', 'photo', 'obj-2')(withPhoto('sky-2')(p))
    const slots = p.room.memory.map((m) => m.slot)
    expect(new Set(slots).size).toBe(2)
  })

  it('taking it down leaves nothing behind', () => {
    const hung = setPostObject('sky-1', 'photo', 'obj-1')(withPhoto('sky-1')(base()))
    expect(setPostObject('sky-1', null, '')(hung).room.memory).toEqual([])
  })

  it('refuses a picture that is not in the project', () => {
    expect(() => setPostObject('nope', 'photo', 'obj-9')(base())).toThrow(/No such entry/)
  })
})
