import { describe, expect, it } from 'vitest'
import { LESSONS } from '../../src/lessons/data/index'
import { clockAt, long, minutes, newLines, schedule, SETS, total, whenText } from '../../src/organise/plan'

const by = (ids: string[]) => ids.map(id => LESSONS.find(l => l.id === id)!)
describe('planning a workshop', () => {
  it('every ready-made set uses real lessons, in the order of the page', () => {
    for (const s of SETS) { const l = by(s.ids); expect(l.every(Boolean), s.name).toBe(true); const n = l.filter(x => x.kind === 'lesson').map(x => x.n); expect(n, s.name).toEqual([...n].sort((a, b) => a - b)) }
  })
  it('the names of the sets fit their length', () => {
    const t = SETS.map(s => total(schedule(by(s.ids)))); expect(t[0]).toBeLessThanOrEqual(80); expect(t[1]).toBeLessThanOrEqual(210); expect(t[2]).toBeLessThanOrEqual(330)
  })
  it('gives every lesson between 10 and 45 minutes', () => { for (const l of LESSONS) { expect(minutes(l), l.id).toBeGreaterThanOrEqual(10); expect(minutes(l), l.id).toBeLessThanOrEqual(45) } })
  it('nobody sits longer than an hour and a half without a break, and the times join up', () => {
    const s = schedule(LESSONS); let sat = 0, at = 0
    for (const x of s) { expect(x.at).toBe(at); at += x.minutes; sat = x.what === 'Break' ? 0 : sat + x.minutes; expect(sat).toBeLessThanOrEqual(100) }
  })
  it('writes times and dates', () => {
    expect([clockAt('2027-01-30T09:50', 25), clockAt('', 75), whenText('2027-01-30T10:00').replace('day,', 'day'), whenText('T10:00'), whenText(''), long(60), long(135), long(45)]).toEqual(['10:15', '1:15', 'Saturday 30 January 2027, 10:00', '10:00', '', '1 hour', '2 hours 15 minutes', '45 minutes'])
  })
  it('shows only the lines that are new', () => {
    expect(newLines('a\n  b\nb\n', 'a\nx\nb\nb\nb\n')).toEqual([{ n: 2, text: 'x' }, { n: 5, text: 'b' }])
  })
  it('every change and challenge has lines to show a helper', () => {
    for (const l of LESSONS) { let code = l.start.code[0].text; for (const s of l.steps) {
      if (s.kind === 'change') for (const e of s.edits) { expect(newLines(code, e.answer).length, `${l.id}: ${e.say}`).toBeGreaterThan(0); code = e.answer }
      if (s.kind === 'challenge') expect(newLines(code, s.answer.code).length, l.id).toBeGreaterThan(0)
    } }
  })
})
