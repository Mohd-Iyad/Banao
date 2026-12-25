// The dots on the wires: how often they are drawn. Every step paints the whole circuit again, and that is most of the work on a weak computer.
import { afterEach, expect, it, vi } from 'vitest'
import { frame, run } from '../../src/app/store'
import { dotSpeed, groupSpeed, startLive } from '../../src/editor/live'

vi.mock('../../src/editor/state', async () => { const { signal } = await import('@preact/signals'); return { showCurrent: signal(true), routes: signal(new Map([['w1', { d: 'M0 0L90 0', pts: [[0, 0], [90, 0]] }]])) } })

afterEach(() => { vi.unstubAllGlobals(); run.value = 'stopped'; frame.value = null })
/** One second on a screen with `hz` pictures a second: how often the dots were drawn, and how far they went */
function second(hz: number) {
  const drawn: number[] = []; let next: ((t: number) => void) | null = null, now = 0
  const element = (): unknown => ({ setAttribute(k: string, v: string) { if (k === 'stroke-dashoffset') drawn.push(+v) }, appendChild: (x: unknown) => x, remove() {} })
  vi.stubGlobal('matchMedia', () => ({ matches: false })); vi.stubGlobal('document', { createElementNS: element }); vi.stubGlobal('performance', { now: () => now })
  vi.stubGlobal('requestAnimationFrame', (f: (t: number) => void) => { next = f; return 1 }); vi.stubGlobal('cancelAnimationFrame', () => { next = null })
  run.value = 'running'; frame.value = { wires: { w1: 0.01 }, parts: {} } as never
  const stop = startLive(element() as SVGGElement); for (let i = 1; i <= hz; i++) { now = i * 1000 / hz; const f = next!; next = null; (f as (t: number) => void)(now) } stop()
  // Two lines make one row of dots, and a dot that has gone 16 further looks the same
  const at = drawn.filter((_, i) => i % 2); let way = 0; for (let i = 1; i < at.length; i++) way += (at[i - 1] - at[i] + 16) % 16
  return { times: at.length, way }
}
it.each([60, 75, 144])('draws the dots about 30 times a second on a screen of %i Hz, at the right speed', hz => {
  const { times, way } = second(hz); expect(times).toBeGreaterThanOrEqual(24); expect(times).toBeLessThanOrEqual(31)
  const speed = groupSpeed(dotSpeed(0.01)); expect(way).toBeGreaterThan(speed * 0.9); expect(way).toBeLessThan(speed * 1.05)
})
