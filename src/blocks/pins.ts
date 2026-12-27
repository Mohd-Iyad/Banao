// Which pins each dropdown offers, for the board in the circuit
import { type BoardType, isEsp } from '../compiler/boards'
import { MEGA, NANO } from '../parts/avr-layout'
import { UNO } from '../parts/uno-layout'
import { espNumber, espPin, SPECS } from '../sim/board/specs'

/** `out`: on and off. `read`: on or off. `press`: has a pull-up for a button. `dim`: brightness. `measure`: a voltage. */
export type PinJob = 'out' | 'read' | 'press' | 'dim' | 'measure'
/** The two pins of the USB cable stay free, so that Serial always works */
const CABLE: Record<BoardType, string[]> = { uno: ['0', '1'], nano: ['0', '1'], mega: ['0', '1'], esp32: ['1', '3'], esp8266: ['RX', 'TX'], esp32s3: ['43', '44'], esp32c3: ['20', '21'] }
const PWM = { uno: UNO.pwm, nano: NANO.pwm, mega: MEGA.pwm }

export function pinsFor(board: BoardType, job: PinJob): string[] {
  // A light that takes colours only knows on and off here
  const all = SPECS[board].pins.filter(p => !CABLE[board].includes(p) && !(job !== 'out' && SPECS[board].rgb && p === SPECS[board].light))
  if (isEsp(board)) {
    const can = (p: string) => espPin(board, espNumber(board, p))
    // Pins that share their measuring part with Wi-Fi come last
    if (job === 'measure') return all.filter(p => can(p).analog).sort((a, b) => +can(a).radio - +can(b).radio)
    return all.filter(p => p !== 'A0' && (job === 'read' || (job === 'press' ? can(p).pulls : can(p).output)))
  }
  if (job === 'measure') return all.filter(p => p[0] === 'A')
  return job === 'dim' ? PWM[board] : all.filter(p => !(board === 'nano' && (p === 'A6' || p === 'A7')))
}
export const lightPin = (board: BoardType) => SPECS[board].light
/** What the menu says. The block itself shows only the name of the pin. */
export const pinLabel = (board: BoardType, pin: string) => pin !== lightPin(board) ? pin : `${pin}  (small light on the board${SPECS[board].lit ? '' : ', works the other way round'})`

/** The pins that new blocks start with */
const USUAL = {
  avr: { led: '13', button: '2', read: '7', knob: 'A0', dim: '9', buzzer: '8', servo: '9', trig: '12', echo: '11', in1: '7', in2: '8', speed: '5', dht: '4' },
  esp32: { led: '2', button: '4', read: '16', knob: '34', dim: '18', buzzer: '19', servo: '13', trig: '5', echo: '17', in1: '26', in2: '27', speed: '25', dht: '15' },
  esp8266: { led: 'D4', button: 'D5', read: 'D6', knob: 'A0', dim: 'D2', buzzer: 'D7', servo: 'D1', trig: 'D6', echo: 'D7', in1: 'D1', in2: 'D2', speed: 'D3', dht: 'D5' },
  esp32s3: { led: '48', button: '4', read: '5', knob: '1', dim: '6', buzzer: '7', servo: '14', trig: '15', echo: '16', in1: '17', in2: '18', speed: '21', dht: '13' },
  esp32c3: { led: '8', button: '3', read: '10', knob: '0', dim: '4', buzzer: '5', servo: '6', trig: '7', echo: '10', in1: '6', in2: '7', speed: '5', dht: '3' },
}
export type PinUse = keyof typeof USUAL.avr
export const usualPin = (board: BoardType, use: PinUse) => USUAL[isEsp(board) ? board : 'avr'][use]
/** A name that some board has. Nothing else may get into the code. */
export const isPin = (v: unknown): v is string => typeof v === 'string' && /^(?:\d{1,2}|A\d{1,2}|D[0-8])$/.test(v)
