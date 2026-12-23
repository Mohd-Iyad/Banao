// Where everything is on the Nano-compatible and the Mega-compatible board. 10 units per hole spacing, from the drawing's top-left corner.
// The 2D drawings and the 3D models are both built from these lists, so they always match.
import type { Pt } from '../model/types'
import { UNO, type Box } from './uno-layout'

const b = (x: number, y: number, w: number, h: number): Box => ({ x, y, w, h })
const to = (n: number, pre = '', from = 0) => Array.from({ length: n - from + 1 }, (_, i) => pre + (i + from))
const placed = (rows: { at: Pt; pins: string[] }[]) => Object.fromEntries(rows.flatMap(s => s.pins.map((id, i) => [id, [s.at[0] + i * 10, s.at[1]] as Pt])))

export const NANO = {
  size: [186, 80] as Pt,
  board: { ...b(7, 2.5, 177, 75), r: 4 },
  mountHoles: [[13, 9], [13, 71], [178, 9], [178, 71]] as Pt[],
  usb: b(0, 26, 24, 28),
  logo: b(32, 28.5, 49, 10),
  words: [32, 46.5] as Pt,
  mainChip: b(88, 30, 20, 20),
  lights: { ON: b(114, 32, 7, 4), L: b(114, 37, 7, 4), TX: b(114, 42, 7, 4), RX: b(114, 47, 7, 4) },
  reset: b(149, 31, 15, 15),
  /** The two lines of legs, from the left */
  rows: [
    { at: [25, 10] as Pt, pins: [...to(12, '', 2).reverse(), 'GND.1', 'RESET', '0', '1'] },
    { at: [25, 70] as Pt, pins: ['13', '3V3', 'AREF', ...to(7, 'A'), '5V', 'RESET.2', 'GND.2', 'VIN'] },
  ],
  pwm: UNO.pwm,
}
export const NANO_PINS = placed(NANO.rows)

export const MEGA = {
  ...UNO,
  size: [413, 210] as Pt,
  board: { ...b(8, .75, 403.5, 208.5), r: 9 },
  mountHoles: [[74, 13], [64, 196], [259, 62], [259, 164], [343, 57], [334, 158]] as Pt[],
  mainChip: b(276, 82, 46, 46),
  progHeader: b(231, 80, 21, 31),
  logo: b(135, 84, 74, 16),
  sockets: [
    { at: [94, 10] as Pt, pins: ['AREF', 'GND.3', ...to(13, '', 8).reverse()] },
    { at: [180, 10] as Pt, pins: to(7).reverse() },
    { at: [268, 10] as Pt, pins: to(21, '', 14) },
    { at: [114, 200] as Pt, pins: ['IOREF', 'RESET', '3V3', '5V', 'GND.1', 'GND.2', 'VIN'] },
    { at: [192, 200] as Pt, pins: to(7, 'A') },
    { at: [276, 200] as Pt, pins: to(15, 'A', 8) },
  ],
  /** The double strip at the right end: two sockets side by side, then the next two 10 units below */
  end: { at: [374, 20] as Pt, pins: ['5V.2', '5V.3', ...to(53, '', 22), 'GND.4', 'GND.5'] },
  pwm: [...to(13, '', 2), '44', '45', '46'],
}
export const MEGA_PINS: Record<string, Pt> = { ...placed(MEGA.sockets), ...Object.fromEntries(MEGA.end.pins.map((id, i) => [id, [MEGA.end.at[0] + i % 2 * 10, MEGA.end.at[1] + (i >> 1) * 10] as Pt])) }
