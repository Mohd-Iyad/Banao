// How the moving and glowing pieces of each kind of part follow its state. Colours and angles are the ones the 2D drawings use.
import { Vector3 } from 'three'
import type { PropValue } from '../model/types'
import type { PartState } from '../parts/def'
import { digits } from '../parts/digits'
import { KNOB } from '../parts/inputs'
import { calm, num, seen } from '../parts/live'
import { armTurn } from '../parts/movement'
import { BLUE, FROST, GLOW, LEAF, RED, type Tones, YELLOW } from '../parts/palette'
import { BAND_COLOR, bandsOf } from '../parts/resistor-code'

/** What looks may do to one part on the table */
export interface Puppet {
  /** Turns a piece clockwise as seen from above */
  turn(piece: string, degrees: number): void
  sink(piece: string, by: number): void
  show(piece: string, on: boolean): void
  tint(piece: string, color: string): void
  /** Lights a piece up. amount 0 to 1 */
  light(piece: string, color: string | Vector3, amount: number): void
  /** Light around a point of the drawing (drawing units), or around a piece */
  glow(at: number[] | string, color: string | Vector3, amount: number): void
  /** Strokes on the display, as in the drawing: "M x y h|v length" */
  strokes(lines: { d: string; color: string }[]): void
}
type Look = (p: Puppet, s: PartState, props: Record<string, PropValue>) => void

const LENS: Record<string, Tones> = { red: RED, yellow: YELLOW, green: LEAF, blue: BLUE, white: FROST }
const clamp = (v: number) => Math.min(1, Math.max(0, v))
/** A small light on a board: body colour, and its shine */
const lamp = (p: Puppet, name: string, on: number, green: boolean) => { p.light('state_' + name, green ? '#A8F5C4' : '#FFE28A', on); p.glow('state_' + name, green ? '#5BE38F' : '#FFC53D', on * .8) }
const reading = (v: number, places: number) => Math.min(99, Math.max(0, v)).toFixed(places).padStart(5, '0')

export const LOOKS: Record<string, Look> = {
  uno(p, s) { for (const n of ['ON', 'L', 'TX', 'RX']) lamp(p, n, seen(s[n === 'ON' ? 'on' : n]), n === 'ON') },
  led(p, s, props) {
    const c = String(props.color) in LENS ? String(props.color) : 'red', b = s.broken ? 0 : seen(s.bright)
    p.tint('state_lens', LENS[c][0]); p.light('state_lens', GLOW[c], b * .92); p.glow([25, 23, 17], GLOW[c], b)
  },
  rgbled(p, s) {
    const c = [s.r, s.g, s.b].map(v => clamp(num(v))), top = s.broken ? 0 : Math.max(...c), mix = new Vector3(...(top > 0 ? c.map(v => Math.sqrt(v / top)) : [1, 1, 1]) as [number, number, number])
    p.tint('state_lens', FROST[0]); p.light('state_lens', mix, Math.sqrt(top) * .85); p.glow([25, 23, 17], mix, Math.sqrt(top))
  },
  resistor(p, _s, props) { bandsOf(num(props.ohms as number, 220)).forEach((n, i) => p.tint(`state_band${i + 1}`, BAND_COLOR[n])) },
  potentiometer(p, s) { p.turn('state_knob', KNOB.from + clamp(num(s.turn, .5)) * (KNOB.to - KNOB.from)) },
  button(p, s) { p.sink('state_cap', s.down ? .55 : 0) },
  servo(p, s) { p.turn('state_horn', armTurn(num(s.angle, 90))) },
  motor(p, s) {
    const rpm = Math.abs(num(s.rpm)), still = calm(), fast = rpm > (still ? 30 : 900)
    p.turn('state_shaft', still ? 0 : num(s.angle) % 360); p.show('state_shaft', !fast); p.show('state_blur', fast)
  },
  buzzer(p, s) { p.show('state_sound', num(s.hz) > 0 && num(s.loud, 1) > .01) },
  relay(p, s) { p.turn('state_arm', s.on ? -19 : 19); lamp(p, 'on', s.on ? 1 : 0, true) },
  ldr(p, s) { p.glow([25, 14, 24], '#FFC53D', seen(s.light) * .4); lamp(p, 'on', s.on ? 1 : 0, true) },
  ir(p, s) { lamp(p, 'on', s.on ? 1 : 0, true) },
  nmos(p, _s, props) { p.show('state_logic', props.model !== 'standard'); p.show('state_standard', props.model === 'standard') },
  supply(p, s) {
    const volts = num(s.volts), amps = num(s.amps), on = 'on' in s ? !!s.on : volts > 0
    p.strokes([{ d: digits(reading(on ? volts : 0, 2), 24, 24, 21), color: '#A8F5C4' }, { d: digits(reading(amps, 3), 24, 53, 21), color: YELLOW[0] }])
    lamp(p, 'output', on ? 1 : 0, true); lamp(p, 'limiting', s.limiting ? 1 : 0, false)
  },
}
LOOKS.pmos = LOOKS.nmos
