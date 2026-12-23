import { describe, expect, it } from 'vitest'
import { EXAMPLES } from '../../src/extras/examples'
import { emptyProject, LIMITS } from '../../src/model/types'
import { fromFile, toFile } from '../../src/save/file'
import { LONG, pack, planLink, projectLink, readHash, unpack } from '../../src/share/link'

const at = 'https://x.test/live/', IDS = ['first-light', 'push-button', 'wifi']
const hash = (l: string) => l.slice(l.indexOf('#'))

describe('a link to a project', () => {
  it('brings back every example exactly, in a link that chats do not cut', async () => {
    for (const e of EXAMPLES) {
      const p = e.project, link = await projectLink(toFile(p), at), s = readHash(hash(link), [])
      expect(link, e.id).toMatch(/^https:\/\/x\.test\/live\/#p=[\w-]+$/); expect(link.length, e.id).toBeLessThan(LONG)
      const r = fromFile(await unpack((s as { packed: string }).packed)); expect(r.ok && toFile(r.project), e.id).toBe(toFile(p))
    }
  })
  it('keeps other alphabets, emoji and blocks', async () => {
    const p = { ...emptyProject('مشروع 🔆'), blocks: '{"a":1}' }, r = fromFile(await unpack(await pack(toFile(p))))
    expect(r.ok && [r.project.meta.title, r.project.blocks]).toEqual(['مشروع 🔆', '{"a":1}'])
  })
  it('refuses a cut, changed or enormous one', async () => {
    const good = await pack(toFile(EXAMPLES[0].project))
    for (const bad of ['', '%%%', 'abc', good.slice(0, good.length / 2)]) await expect(unpack(bad), bad.slice(0, 9)).rejects.toThrow()
    await expect(unpack(await pack(JSON.stringify('a'.repeat(LIMITS.bytes + 10))))).rejects.toThrow('too big')
  })
})
describe('a link to a workshop', () => {
  it('keeps the lessons in order, with name, time and place', () => {
    const plan = { title: 'Robots & code + fun #1', ids: ['wifi', 'first-light'], when: '2027-01-30T10:00', where: 'Room 2' }
    expect(readHash(hash(planLink(plan, at)), IDS)).toEqual({ kind: 'plan', plan })
  })
  it('leaves out lessons it does not know, doubles and strange text', () => {
    expect(readHash('#w=first-light.nope.first-light.__proto__&t=a%0Ab%00&d=tomorrow&at=' + 'x'.repeat(500), IDS)).toEqual({ kind: 'plan', plan: { title: 'a b', ids: ['first-light'], when: '', where: 'x'.repeat(80) } })
  })
  it('an ordinary address asks for nothing', () => { for (const h of ['', '#', '#top', '#x=1']) expect(readHash(h, IDS)).toBeNull() })
  it('reads the link of a live class, however it was typed', () => {
    expect(readHash('#c=K7P2QM', [])).toEqual({ kind: 'class', id: 'K7P2QM' }); expect(readHash('#c=k7p-2qm', [])).toEqual({ kind: 'class', id: 'K7P2QM' }); expect(readHash('#c=<b>', [])).toEqual({ kind: 'class', id: 'B' })
  })
})
