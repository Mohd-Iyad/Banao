import type { Pt } from '../model/types'
import { BREAD, CREAM, INK, METAL, PLASTIC, SKY, type Tones } from './palette'

const f = (n: number) => String(Math.round(n * 100) / 100)
const paint = (fill: string | null, stroke?: string | null, sw = 1.5) => ` fill="${fill ?? 'none'}"` + (stroke ? ` stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round"` : '')

export const rect = (x: number, y: number, w: number, h: number, r = 0, fill: string | null = null, stroke?: string | null, sw?: number) =>
  `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="${f(r)}"${paint(fill, stroke, sw)}/>`
export const circ = (x: number, y: number, r: number, fill: string | null = null, stroke?: string | null, sw?: number) =>
  `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}"${paint(fill, stroke, sw)}/>`
export const path = (d: string, fill: string | null = null, stroke?: string | null, sw?: number) => `<path d="${d}"${paint(fill, stroke, sw)}/>`
export const group = (cls: string, inner: string, extra = '') => `<g${cls ? ` class="${cls}"` : ''}${extra ? ' ' + extra : ''}>${inner}</g>`

export interface TextLook { size?: number; anchor?: 'start' | 'middle' | 'end'; fill?: string; weight?: number; up?: boolean; cls?: string }
/** up: reads from bottom to top */
export const text = (x: number, y: number, s: string | number, o: TextLook = {}) =>
  `<text${o.cls ? ` class="${o.cls}"` : ''} x="${f(x)}" y="${f(y)}" font-family="Atkinson Hyperlegible Next, Segoe UI, sans-serif" font-size="${o.size ?? 7.5}" font-weight="${o.weight ?? 600}" text-anchor="${o.anchor ?? 'middle'}" fill="${o.fill ?? CREAM}" pointer-events="none"${o.up ? ` transform="rotate(-90 ${f(x)} ${f(y)})"` : ''}>${s}</text>`

/** Metal leg. The centre line ends exactly on the pin. */
export const lead = (d: string) => path(d, null, INK, 4) + path(d, null, METAL[0], 1.8)
/** Coloured wire with a bare metal end on the pin */
export const cable = (d: string, colour: string, end: string) => lead(end) + path(d, null, INK, 5.4) + path(d, null, colour, 3)

const RINGS = 14
/** Soft round light made of see-through circles */
export const rings = (x: number, y: number, r: number, colour: string, alpha: number) => Array.from({ length: RINGS }, (_, i) => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r * (1 - i / RINGS))}" fill="${colour}" fill-opacity="${alpha}"/>`).join('')
/** Hidden until live() sets its opacity. Needs nothing else on the page, such as shared gradients. */
export const glow = (cls: string, x: number, y: number, r: number, colour: string) =>
  group(cls, rings(x, y, r, 'currentColor', .13), `opacity="0" color="${colour}" pointer-events="none"`)

/** The one mark every damaged part gets */
export const scorch = (x: number, y: number, size = 1) => group('p-scorch',
  `<g transform="translate(${f(x)} ${f(y)}) scale(${size})">` +
  `<path d="M-12 -2C-15 -8 -9 -12 -5 -10C-3 -15 5 -14 6 -10C12 -11 14 -5 12 -1C15 4 10 9 6 8C4 13 -4 13 -6 9C-12 10 -14 3 -12 -2Z" fill="${INK}" fill-opacity=".55"/>` +
  path('M-8 -1C-10 -5 -6 -8 -3 -6.5C-1 -10 4 -9 4.5 -6C8 -7 10 -3 8 0C10 3 7 6 4 5C2 9 -3 8 -4 5.5C-8 6 -9 2 -8 -1Z', '#4A3428') +
  path('M0 0L-4.5 -3.5M0 0L4 -4L3.5 -6M0 0L5.5 2M0 0L-1 5.5M0 0L-5.5 1.5', null, '#F0BE86', 1.3) + '</g>', 'opacity="0" pointer-events="none"')

/** Black strip with straight pins going down to pinY, and the pin names above it */
export function headerDown(names: string[], x0: number, blockY: number, pinY: number) {
  const n = names.length
  return names.map((_, i) => lead(`M${x0 + i * 10} ${blockY + 4}V${pinY}`)).join('') +
    rect(x0 - 5, blockY, n * 10, 8, 1.5, PLASTIC[0], INK, 1.2) + rect(x0 - 3.5, blockY + 1.4, n * 10 - 3, 1.6, .8, PLASTIC[1]) +
    names.map((s, i) => text(x0 + i * 10 + 2.6, blockY - 3.5, s, { anchor: 'start', up: true })).join('')
}
/** Black strip with straight pins going up to pinY, and the pin names below it */
export function headerUp(names: string[], x0: number, blockY: number, pinY: number) {
  const n = names.length
  return names.map((_, i) => lead(`M${x0 + i * 10} ${blockY + 4}V${pinY}`)).join('') +
    rect(x0 - 5, blockY, n * 10, 8, 1.5, PLASTIC[0], INK, 1.2) + rect(x0 - 3.5, blockY + 1.4, n * 10 - 3, 1.6, .8, PLASTIC[1]) +
    names.map((s, i) => text(x0 + i * 10 + 2.6, blockY + 11, s, { anchor: 'end', up: true })).join('')
}
/** Black strip with straight pins going left to pinX, and the pin names to its right */
export function headerSide(names: string[], pinX: number, blockX: number, y0: number) {
  const n = names.length
  return names.map((_, i) => lead(`M${blockX + 4} ${y0 + i * 10}H${pinX}`)).join('') +
    rect(blockX, y0 - 5, 8, n * 10, 1.5, PLASTIC[0], INK, 1.2) + rect(blockX + 1.4, y0 - 3.5, 1.6, n * 10 - 3, .8, PLASTIC[1]) +
    names.map((s, i) => text(blockX + 11, y0 + i * 10 + 2.7, s, { anchor: 'start' })).join('')
}
/** A chip with two rows of `n` legs, 3 holes apart, seen from above. The notch and the dot are at its first leg. */
export const dip = (n: number, label: string, size: number, at: Pt = [5 * n + 7, 27.8]) => Array.from({ length: n }, (_, i) => lead(`M${i * 10 + 10} 15V10`) + lead(`M${i * 10 + 10} 35V40`)).join('') +
  rect(3, 13, 10 * n + 4, 24, 2.5, PLASTIC[0], INK) + rect(4.5, 32, 10 * n + 1, 3.8, 1.5, PLASTIC[2]) + rect(10, 15, 10 * n - 5, 1.8, .9, PLASTIC[1]) + path('M3.7 21a4 4 0 0 1 0 8z', PLASTIC[1], INK, 1) + circ(10, 31, 1.7, CREAM) + text(...at, label, { size })
/** A power part with a metal back and three legs. `inner` is what is printed on it. */
export const to220 = (inner: string) => [10, 20, 30].map(x => lead(`M${x} 56V85`)).join('') + rect(2, 2, 36, 30, 2.5, METAL[0], INK) + rect(4, 3.8, 32, 1.6, .8, METAL[1]) + circ(20, 13.5, 5.5, CREAM, INK, 1.2) +
  rect(1, 23, 38, 36, 2.5, PLASTIC[0], INK) + rect(3, 25, 34, 1.8, .9, PLASTIC[1]) + rect(1.7, 55, 36.6, 3.3, 1, PLASTIC[2]) + inner + scorch(32, 22, .8)
/** Small screw that sets a level, 18 square */
export const trimmer = (x: number, y: number) => rect(x, y, 18, 18, 2, SKY[0], INK, 1.2) + rect(x + 1.4, y + 13.4, 15.2, 3.2, 1, SKY[2]) +
  circ(x + 9, y + 8.2, 5.4, METAL[0], INK, 1) + path(`M${x + 6} ${y + 8.2}h6M${x + 9} ${y + 5.2}v6`, null, INK, 1.3)
export const smallChip = (x: number, y: number, w: number, h: number) =>
  [0, 1, 2, 3].map(i => rect(x + w / 4 * (i + .5) - 1.3, y - 3, 2.6, h + 6, .6, METAL[0], INK, .7)).join('') +
  rect(x, y, w, h, 1.5, PLASTIC[0], INK, 1.2) + rect(x + 1.4, y + 1.4, w - 2.8, 2, .8, PLASTIC[1]) + circ(x + 3.6, y + h - 3.6, 1.1, METAL[2])
export const mountHole = (x: number, y: number, r: number) => circ(x, y, r + 1.8, METAL[0], INK, 1) + circ(x, y, r - .4, BREAD[1], INK, 1)
export const pcb = (x: number, y: number, w: number, h: number, r: number, c: Tones) => rect(x, y, w, h, r, c[0], INK) +
  path(`M${x + 2} ${y + h - 3.6}h${w - 4}v.2a2.6 2.6 0 0 1 -2.6 2.6h${f(9.2 - w)}a2.6 2.6 0 0 1 -2.6 -2.6z`, c[2]) + rect(x + r, y + 1.8, w - 2 * r, 1.5, .75, c[1])
/** Tiny light on a board: a dim body, and a lit layer called `cls` */
export const lamp = (cls: string, x: number, y: number, w: number, h: number, off: string, lit: string, shine: string) => rect(x, y, w, h, 1.2, off, INK, 1) +
  group(cls, rings(x + w / 2, y + h / 2, w * 1.3, 'currentColor', .13) + rect(x, y, w, h, 1.2, lit, INK, 1), `opacity="0" color="${shine}" pointer-events="none"`)
export const chipResistor = (x: number, y: number) => rect(x - 5, y - 2.6, 10, 5.2, .8, METAL[0], INK, .8) + rect(x - 2.6, y - 2.6, 5.2, 5.2, 0, BREAD[2])

/** Stretch parts: `body` draws with the first lead at 0,0 and the second at (length, 0). Without a span the drawing starts at its own top-left corner. */
export const stretch = (anchor: Pt, natural: number, span: number | undefined, body: (length: number) => string) =>
  span === undefined ? `<g transform="translate(${anchor[0] * 10} ${anchor[1] * 10})">${body(natural * 10)}</g>` : body(span * 10)
