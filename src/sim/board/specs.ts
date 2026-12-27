// How the boards differ, for the simulation. Pin ids are the ones in src/parts.
import type { BoardType } from '../../compiler/boards'

export interface BoardSpec {
  type: BoardType
  /** Pins a program can use */
  pins: string[]
  /** Highest voltage of a pin, and the supply pin it comes from */
  volts: number; rail: string
  /** Below `low` reads LOW, above `high` reads HIGH, and in between nothing changes */
  low: number; high: number
  /** The computer's end of the USB cable holds this pin high */
  heard: string
  /** The small light on the board, and the level that lights it */
  light: string; lit: boolean
  /** The small light takes a colour as a message, like a light stick */
  rgb?: true
  /** The pins of the two-wire bus, where the program cannot choose others. Without it: A4 and A5. */
  wire?: [sda: string, scl: string]
}
const N = (from: number, to: number, pre = '') => Array.from({ length: to - from + 1 }, (_, i) => pre + (from + i))
export const ESP32_PINS = ['0', '1', '2', '3', '4', '5', '12', '13', '14', '15', '16', '17', '18', '19', '21', '22', '23', '25', '26', '27', '32', '33', '34', '35', '36', '39']
/** NodeMCU name -> number of the pin in the chip. A0 is 17, as in the ESP8266 core. */
export const ESP8266_GPIO: Record<string, number> = { D0: 16, D1: 5, D2: 4, D3: 0, D4: 2, D5: 14, D6: 12, D7: 13, D8: 15, RX: 3, TX: 1, A0: 17 }

/** All pins that the boards of the newer chips bring out: ESP32-S3-DevKitC-1 and ESP32-C3-DevKitM-1 */
export const S3_PINS = [...N(0, 21), ...N(35, 48)], C3_PINS = [...N(0, 10), ...N(18, 21)]

export const SPECS: Record<BoardType, BoardSpec> = {
  uno: { type: 'uno', pins: [...N(0, 13), ...N(0, 5, 'A')], volts: 5, rail: '5V', low: 1.5, high: 3, heard: '0', light: '13', lit: true },
  // A6 and A7 of the Nano can only measure: inside the chip they lead nowhere else
  nano: { type: 'nano', pins: [...N(0, 13), ...N(0, 7, 'A')], volts: 5, rail: '5V', low: 1.5, high: 3, heard: '0', light: '13', lit: true },
  mega: { type: 'mega', pins: [...N(0, 53), ...N(0, 15, 'A')], volts: 5, rail: '5V', low: 1.5, high: 3, heard: '0', light: '13', lit: true, wire: ['20', '21'] },
  esp32: { type: 'esp32', pins: ESP32_PINS.filter(p => p !== '0'), volts: 3.3, rail: '3V3', low: 0.825, high: 2.475, heard: '3', light: '2', lit: true },
  esp8266: { type: 'esp8266', pins: Object.keys(ESP8266_GPIO), volts: 3.3, rail: '3V3', low: 0.825, high: 2.475, heard: 'RX', light: 'D4', lit: false },
  esp32s3: { type: 'esp32s3', pins: S3_PINS, volts: 3.3, rail: '3V3', low: 0.825, high: 2.475, heard: '44', light: '48', lit: true, rgb: true },
  esp32c3: { type: 'esp32c3', pins: C3_PINS, volts: 3.3, rail: '3V3', low: 0.825, high: 2.475, heard: '20', light: '8', lit: true, rgb: true },
}
export interface EspCan { analog: boolean; output: boolean; pulls: boolean; dac: boolean; /** Shares its measuring part with Wi-Fi */ radio: boolean }
/** What each pin of an ESP can do */
export const espPin = (type: BoardType, n: number): EspCan => type === 'esp32'
  ? { analog: [0, 2, 4, 12, 13, 14, 15, 25, 26, 27, 32, 33, 34, 35, 36, 39].includes(n), output: n < 34, pulls: n < 34, dac: n === 25 || n === 26, radio: n < 32 }
  : type === 'esp32s3' ? { analog: n > 0 && n < 21, output: true, pulls: true, dac: false, radio: n > 10 }
  // Pin 5 of the C3 has a measuring part too, but Espressif took it out of use: it gives wrong numbers
  : type === 'esp32c3' ? { analog: n < 5, output: true, pulls: true, dac: false, radio: false }
  : { analog: n === 17, output: n < 17, pulls: n < 16, dac: false, radio: false }
/** The number that a program uses for a pin of an ESP board */
export const espNumber = (type: BoardType, id: string) => type === 'esp8266' ? ESP8266_GPIO[id] : +id
