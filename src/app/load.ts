// What the loading screen waits for. The bar shows what has really arrived.
import { signal } from '@preact/signals'
import { lessons } from '../lessons/state'
import type { Lesson } from '../lessons/types'
import { exists, fetchPiece } from './pieces'

interface Item { say: string; weight: number; load: () => Promise<unknown>; /** The page opens without waiting for it */ extra?: boolean }
const piece = (say: string, weight: number, ...paths: string[]): Item[] => paths.some(exists) ? [{ say, weight, load: () => Promise.all(paths.map(fetchPiece)) }] : []
const FACES = ['400 16px "Atkinson Hyperlegible Next"', '600 16px "Atkinson Hyperlegible Next"', '700 16px "Atkinson Hyperlegible Next"', '400 14px "Atkinson Hyperlegible Mono"', '600 14px "Atkinson Hyperlegible Mono"']
const D3 = '../view3d/View3D.tsx', BAR = '../instruments/InstrumentsBar.tsx'

const items: Item[] = [
  { say: 'the letters', weight: 1, load: () => Promise.all(FACES.map(f => document.fonts.load(f, 'Aa0Ω'))).catch(() => {}) },
  ...piece('the wiring area', 3, './Wiring.tsx', '../editor/PartsDrawer.tsx'),
  ...piece('the code box', 4, '../code/CodePanel.tsx'),
  ...(exists(BAR) ? [{ say: 'the instruments', weight: 1, load: () => fetchPiece(BAR).catch(() => {}) }] : []), // the bar has its own Try again
  ...piece('your files', 1, '../save/FileMenu.tsx', '../extras/ExtrasMenu.tsx'),
  ...(exists('../lessons/data/index.ts') ? [{ say: 'the lessons', weight: 2, load: async () => { const m = await fetchPiece('../lessons/data/index.ts'); if (!lessons.value.length) lessons.value = m!.LESSONS as Lesson[] } }] : []),
  // The 3D view is drawn only when it is opened. Its files come now, so that it opens at once and works without internet.
  ...(exists(D3) ? [{ say: 'the 3D view', weight: 6, extra: true, load: async () => { const m = await fetchPiece(D3); await (m!.preload as (() => Promise<unknown>) | undefined)?.() } }] : []),
]
const needed = items.filter(i => !i.extra), all = needed.reduce((n, i) => n + i.weight, 0)

export const loading = signal<{ part: number; done: number; total: number; say: string; state: 'loading' | 'failed' | 'ready' }>({ part: 0, done: 0, total: needed.length, say: needed[0].say, state: 'loading' })

/** Done when the home page can open. The rest goes on arriving behind it. */
export function loadAll(): Promise<void> {
  const left = new Set(needed); let weight = 0
  const show = () => { const first = [...left][0]; loading.value = { part: weight / all, done: needed.length - left.size, total: needed.length, say: first?.say ?? '', state: first ? 'loading' : 'ready' } }
  show()
  const page = Promise.all(needed.map(async i => {
    try { await i.load() } catch (e) { loading.value = { ...loading.value, say: i.say, state: 'failed' }; throw e }
    left.delete(i); weight += i.weight; if (loading.value.state !== 'failed') show()
  })).then(() => {})
  for (const i of items) if (i.extra) i.load().catch(() => { /* the 3D view has its own Try again */ })
  return page
}
