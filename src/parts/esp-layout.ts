// Where everything is on the two ESP boards. 10 units per hole spacing, from the board's top-left corner.
// The 2D drawings and the 3D models are both built from this list, so they always match.
import type { Pt } from '../model/types'
import type { Box } from './uno-layout'

const b = (x: number, y: number, w: number, h: number): Box => ({ x, y, w, h })
export const ESP = {
  size: [220, 120] as Pt,
  board: { ...b(6, .75, 213.25, 118.5), r: 7 },
  mountHoles: [[17, 12], [208, 12], [17, 108], [208, 108]] as Pt[],
  usb: b(0, 48, 24, 24),
  buttons: [b(27, 39, 14, 11), b(27, 70, 14, 11)],
  regulator: b(30, 54, 18, 12),
  usbChip: b(54, 50, 20, 20),
  lights: { ON: b(80, 42, 9, 5.4), L: b(80, 53, 9, 5.4) },
  logo: b(80, 66, 40, 9),
  can: b(126, 38, 48, 44),
  antenna: b(174, 34, 45.25, 52),
  top: 10, bottom: 110, first: 40,
  pins: {
    esp32: [['VIN', 'GND.1', '13', '12', '14', '27', '26', '25', '33', '32', '35', '34', '39', '36', 'EN'], ['3V3', 'GND.2', '15', '2', '4', '16', '17', '5', '18', '19', '21', '3', '1', '22', '23']],
    esp8266: [['VIN', 'GND.1', 'RST', 'EN', '3V3', 'GND.2', 'CLK', 'SD0', 'CMD', 'SD1', 'SD2', 'SD3', 'RSV.1', 'RSV.2', 'A0'], ['3V3.2', 'GND.3', 'TX', 'RX', 'D8', 'D7', 'D6', 'D5', 'GND.4', '3V3.3', 'D4', 'D3', 'D2', 'D1', 'D0']],
  },
}
/** Pin id -> centre of its pin, in drawing units */
export const espPins = (type: 'esp32' | 'esp8266'): Record<string, Pt> => Object.fromEntries(ESP.pins[type].flatMap((row, r) => row.map((id, i) => [id, [ESP.first + i * 10, r ? ESP.bottom : ESP.top] as Pt])))
