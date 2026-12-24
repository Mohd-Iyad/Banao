import { beforeEach, describe, expect, it, vi } from 'vitest'

// The tab is what a browser keeps for one tab only: the same store is a reload, an empty one is a new tab
const store = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v) }, removeItem: (k: string) => { m.delete(k) } } }
let tab = store(), leave = () => {}

async function load() {
  vi.resetModules()
  const place = await import('../../src/app/place'), state = await import('../../src/lessons/state'), app = await import('../../src/app/store')
  state.lessons.value = (await import('../../src/lessons/data')).LESSONS
  place.begin()
  return { ...place, ...state, ...app }
}

beforeEach(() => {
  tab = store()
  vi.stubGlobal('sessionStorage', { getItem: (k: string) => tab.getItem(k), setItem: (k: string, v: string) => tab.setItem(k, v), removeItem: (k: string) => tab.removeItem(k) })
  vi.stubGlobal('history', { state: null, pushState() {}, replaceState() {}, back() {} })
  vi.stubGlobal('document', { querySelector: () => null, baseURI: 'http://localhost/', addEventListener() {}, removeEventListener() {} })
  vi.stubGlobal('requestAnimationFrame', () => 0)
  vi.stubGlobal('window', globalThis)
  vi.stubGlobal('addEventListener', (type: string, f: () => void) => { if (type === 'pagehide') leave = f })
})

describe('carry on, on the home page', () => {
  it('offers the lesson of this tab, also after a reload, and nothing in a new tab', async () => {
    const a = await load(); expect(a.carryOn()).toBe(null)
    a.choose('workshop'); a.goLesson('turn-a-knob'); a.goHome(); leave()
    expect(a.carryOn()).toMatchObject({ lesson: { id: 'turn-a-knob' }, step: 1 })
    const b = await load(); expect(b.carryOn()).toMatchObject({ lesson: { id: 'turn-a-knob' }, step: 1 })
    b.carryOn()!.go(); expect([b.screen.value, b.lessonId.value]).toEqual(['lesson', 'turn-a-knob'])
    tab = store(); const c = await load(); expect(c.carryOn()).toBe(null)
  })
  it('offers the next lesson when this one is finished', async () => {
    const a = await load(); a.choose('workshop'); a.goLesson('first-light'); a.doneIds.value = ['first-light']; a.goHome()
    const next = a.follows(a.lessonOf('first-light')!)!
    expect(a.carryOn()).toMatchObject({ lesson: { id: next.id }, step: null })
  })
  it('offers the workbench only when there is a circuit of their own on it', async () => {
    const a = await load(); a.choose('advanced'); a.goHome(); expect(a.carryOn()).toBe(null)
    a.choose('advanced'); a.setCode('void setup() {}\nvoid loop() {}\n'); a.goHome()
    expect(a.carryOn()!.bench).toBeTruthy(); a.carryOn()!.go(); expect(a.screen.value).toBe('bench')
  })
})
