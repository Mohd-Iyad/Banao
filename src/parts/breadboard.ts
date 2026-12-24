import type { PartDef, PinDef } from './def'
import { BREAD, HOLE, INK, MINUS, PLUS, SOFT } from './palette'
import { path, rect, text } from './svg'

/** Rows of holes, top to bottom, and their height in hole spacings. Rows e and f are 3 apart, across the middle gap. */
export const ROWS = { j: 6, i: 7, h: 8, g: 9, f: 10, e: 13, d: 14, c: 15, b: 16, a: 17 } as const
export const RAILS = { tp: 2, tn: 3, bn: 20, bp: 21 } as const
export const COLS = 30, RAIL_HOLES = 25
/** Holes are under each other: column n is at n + 1. The rails skip every sixth place. */
export const colX = (n: number) => n + 1
export const railX = (n: number) => n + 1 + Math.floor((n - 1) / 5)

const count = (n: number) => Array.from({ length: n }, (_, i) => i + 1)
const rows = Object.entries(ROWS), rails = Object.entries(RAILS)
/** Both kinds differ only in how long they are. `shift`: how far the holes of the lines start after the first column. */
interface Kind { type: string; name: string; words: string[]; help: string; cols: number; railHoles: number; shift: number }
function make({ type, name, words, help, cols, railHoles, shift }: Kind): PartDef {
  const holes: PinDef[] = rows.flatMap(([r, y]) => count(cols).map(n => ({
    id: r + n, name: `Hole ${r}${n}`, help: `Joined to the other holes in column ${n}, rows ${'fghij'.includes(r) ? 'f to j' : 'a to e'}.`, at: [colX(n), y] as [number, number], role: 'passive' as const, hole: true,
  })))
  const lines: PinDef[] = rails.flatMap(([r, y]) => count(railHoles).map(n => {
    const plus = r[1] === 'p', where = r[0] === 't' ? 'Top' : 'Bottom'
    return {
      id: r + n, name: `${where} ${plus ? '+' : '-'} line, hole ${n}`, help: `All the holes along this ${plus ? 'red' : 'blue'} line are joined. Use it for ${plus ? 'power (+)' : 'ground (-)'}.`,
      at: [railX(n) + shift, y] as [number, number], role: 'passive' as const, hole: true,
    }
  }))
  const pins = [...holes, ...lines], W = (cols + 3) * 10, H = 230
  const squares = (half: number) => pins.map(({ at: [x, y] }) => `M${x * 10 - half} ${y * 10 - half}h${half * 2}v${half * 2}h${-half * 2}z`).join('')
  function draw() {
    const line = (y: number, colour: string) => rect(16, y, W - 32, 1.6, .8, colour)
    const sign = (x: number, y: number, plus: boolean) => path(`M${x - 2.6} ${y}h5.2` + (plus ? `M${x} ${y - 2.6}v5.2` : ''), null, plus ? PLUS : MINUS, 1.6)
    return rect(.75, .75, W - 1.5, H - 1.5, 7, BREAD[0], INK) +
      path(`M2 221v1a5.6 5.6 0 0 0 5.6 5.6h${W - 15.2}a5.6 5.6 0 0 0 5.6 -5.6v-1a5.6 5.6 0 0 1 -5.6 3h-${W - 15.2}a5.6 5.6 0 0 1 -5.6 -3z`, BREAD[2]) + rect(8, 2.6, W - 16, 1.8, .9, BREAD[1]) +
      rect(1.5, 110, W - 3, 10, 0, BREAD[2]) + rect(1.5, 110, W - 3, 2.6, 0, '#C4B28E') + rect(1.5, 43.2, W - 3, 1, 0, BREAD[2]) + rect(1.5, 186.6, W - 3, 1, 0, BREAD[2]) +
      line(11.2, PLUS) + line(37.4, MINUS) + line(191.2, MINUS) + line(217.2, PLUS) +
      [9, W - 9].map(x => rails.map(([r, y]) => sign(x, y * 10, r[1] === 'p')).join('') + rows.map(([r, y]) => text(x, y * 10 + 2.4, r, { size: 8, fill: SOFT })).join('')).join('') +
      path(squares(3), '#CDBD9B') + path(squares(2.2), HOLE) +
      count(cols).filter(n => n === 1 || n % 5 === 0).map(n => text(colX(n) * 10, 53, n, { fill: SOFT }) + text(colX(n) * 10, 182.4, n, { fill: SOFT })).join('')
  }
  return {
    type, name, group: 'Boards', words, help, size: [cols + 3, 23], anchor: [0, 0], mount: 'base', pins,
    joined: [
      ...count(cols).flatMap(n => ['abcde', 'fghij'].map(h => [...h].map(r => r + n))),
      ...rails.map(([r]) => count(railHoles).map(n => r + n)),
    ],
    props: [], controls: [], stateKeys: [], draw,
  }
}

export const breadboard = make({
  type: 'breadboard', name: 'Breadboard', words: ['bread board', 'holes', 'prototype', 'plug', 'half'], cols: COLS, railHoles: RAIL_HOLES, shift: 0,
  help: 'A board full of holes that joins parts without glue or solder. The five holes in each short column are joined inside.',
})
export const breadboard63 = make({
  type: 'breadboard63', name: 'Large breadboard', words: ['bread board', 'holes', 'prototype', 'plug', 'full', 'big', 'long', '830'], cols: 63, railHoles: 50, shift: 2,
  help: 'The same as the breadboard, but twice as long. There is room for many chips on it.',
})
