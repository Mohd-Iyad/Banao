// Where everything is on the Uno-compatible board. 10 units per hole spacing, from the board's top-left corner.
// The 2D drawing and the 3D model are both built from this list, so they always match.
import type { Pt } from '../model/types'

export interface Box { x: number; y: number; w: number; h: number }
const b = (x: number, y: number, w: number, h: number): Box => ({ x, y, w, h })

export const UNO = {
  size: [270, 210] as Pt,
  board: { ...b(8, .75, 261.25, 208.5), r: 9 },
  mountHoles: [[74, 13], [64, 196], [259, 62], [259, 164]] as Pt[],
  reset: b(16, 9, 19, 19),
  usb: b(0, 36, 58, 44),
  power: b(0, 142, 50, 38),
  lights: { L: b(109, 43, 10, 6), TX: b(109, 55, 10, 6), RX: b(109, 67, 10, 6), ON: b(221, 43, 10, 6) },
  usbChip: b(75, 46, 19, 24),
  regulator: b(58, 90, 30, 23),
  crystal: b(101, 118, 13, 32),
  mainChip: b(124, 119, 124, 38),
  progHeader: b(231, 80, 21, 31),
  capacitors: [[76, 139], [76, 167]] as Pt[],
  smallParts: [[106, 78], [106, 88], [106, 98]] as Pt[],
  logo: b(135, 80, 74, 16),
  /** Socket strips: the first hole, then one every 10 units to the right */
  sockets: [
    { at: [94, 10] as Pt, pins: ['AREF', 'GND.3', '13', '12', '11', '10', '9', '8'] },
    { at: [180, 10] as Pt, pins: ['7', '6', '5', '4', '3', '2', '1', '0'] },
    { at: [120, 200] as Pt, pins: ['IOREF', 'RESET', '3V3', '5V', 'GND.1', 'GND.2', 'VIN'] },
    { at: [200, 200] as Pt, pins: ['A0', 'A1', 'A2', 'A3', 'A4', 'A5'] },
  ],
  /** Pins that can dim (analogWrite) */
  pwm: ['3', '5', '6', '9', '10', '11'],
}
/** Pin id -> centre of its socket, in drawing units */
export const UNO_PINS: Record<string, Pt> = Object.fromEntries(UNO.sockets.flatMap(s => s.pins.map((id, i) => [id, [s.at[0] + i * 10, s.at[1]] as Pt])))
