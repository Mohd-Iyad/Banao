// When the moving dots go off by themselves, and what the switch does then
import { beforeEach, describe, expect, it, vi } from 'vitest'
vi.hoisted(() => { Object.assign(globalThis, { document: { baseURI: 'http://localhost/', addEventListener() {} } }) })
import { openProject, project, screen } from '../../src/app/store'
import { emptyProject } from '../../src/model/types'
import { anyway, big, dotsOn, MOST_WIRES, pressCurrent, showAnyway, SLACK, tooBig } from '../../src/editor/current'
import { dotSpeed, groupSpeed } from '../../src/editor/live'
import { showCurrent } from '../../src/editor/state'

const wires = (n: number) => ({ ...emptyProject(), wires: Array.from({ length: n }, (_, i) => ({ id: `w${i}`, from: 'a:1', to: 'b:1', color: 'red', bends: [] })) }) as unknown as ReturnType<typeof emptyProject>
const cut = (n: number) => { project.value = wires(n) }

beforeEach(() => { screen.value = 'bench'; openProject(wires(3)); showCurrent.value = true })
describe('moving dots in a very big circuit', () => {
  it('has a little slack at the limit', () => {
    expect(tooBig(MOST_WIRES, false)).toBe(false); expect(tooBig(MOST_WIRES + 1, false)).toBe(true)
    expect(tooBig(MOST_WIRES - SLACK + 1, true)).toBe(true); expect(tooBig(MOST_WIRES - SLACK, true)).toBe(false)
  })
  it('works as a plain switch in a normal circuit', () => {
    expect(dotsOn.value).toBe(true); expect(pressCurrent()).toBe(true); expect(dotsOn.value).toBe(false); expect(pressCurrent()).toBe(true); expect(dotsOn.value).toBe(true)
  })
  it('goes off by itself, and comes back when wires are taken away', () => {
    cut(MOST_WIRES + 1); expect(dotsOn.value).toBe(false)
    cut(MOST_WIRES); expect(dotsOn.value).toBe(false)
    cut(MOST_WIRES - SLACK); expect(dotsOn.value).toBe(true)
  })
  it('asks first, and changes nothing until the answer', () => {
    cut(400); expect(pressCurrent()).toBe(false); expect(dotsOn.value).toBe(false)
    showAnyway(); expect(dotsOn.value).toBe(true); cut(401); expect(dotsOn.value).toBe(true)
  })
  it('asks again after it was switched off', () => {
    cut(400); showAnyway(); expect(pressCurrent()).toBe(true); expect(dotsOn.value).toBe(false); expect(pressCurrent()).toBe(false)
  })
  it('asks again in another circuit', () => { cut(400); showAnyway(); openProject(wires(400)); expect(dotsOn.value).toBe(false); expect(anyway.value).toBe(false) })
  it('never stops the dots in a lesson', () => { cut(400); screen.value = 'hello'; expect(big.value).toBe(false); showCurrent.value = true; expect(dotsOn.value).toBe(true) })
})
describe('dots that move together', () => {
  it('keeps the direction, and nothing stands still that should move', () => { for (const a of [1.1e-4, 1e-3, .02, .5]) { expect(groupSpeed(dotSpeed(a))).toBeGreaterThan(0); expect(groupSpeed(dotSpeed(-a))).toBeLessThan(0) } expect(groupSpeed(0, 30)).toBe(0) })
  it('stays close to the true speed, with few groups', () => { const all = new Set<number>(); for (let v = 10; v <= 90; v += .1) { const g = groupSpeed(v); all.add(g); expect(Math.abs(g - v)).toBeLessThanOrEqual(2.51) } expect(all.size).toBeLessThan(20) })
  it('does not jump to and fro between two groups', () => { expect(groupSpeed(33, 30)).toBe(30); expect(groupSpeed(34, 30)).toBe(35); expect(groupSpeed(32, 35)).toBe(35); expect(groupSpeed(-30, 30)).toBe(-30) })
})
