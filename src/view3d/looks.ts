// How the moving and glowing pieces of each kind of part follow its state. Colours and angles are the ones the 2D drawings use.
import { Vector3 } from 'three'
import type { PropValue } from '../model/types'
import type { PartState } from '../parts/def'
import { BARS, BAR_SIZE, lcdText, oledDots } from '../parts/displays'
import { DOT, LETTER, letters } from '../parts/letters'
import { BAR } from '../parts/lights'
import { bitX, BITS, FLIP, PULSES, SLIDE } from '../parts/logic-inputs'
import { digits } from '../parts/digits'
import { hertz, picture } from '../parts/siggen'
import { DATA, stepText } from '../parts/wordgen'
import { PHONE, PHONE_SIZE, phoneText } from '../parts/gadgets'
import { BUTTONS, PAD } from '../parts/keys'
import { DIGIT_SIZE, downhill, fourDigits, held, leaning } from '../parts/gear'
import { GRID, gridDots, LCD16_AT, pixel, PIXELS } from '../parts/more-lights'
import { NOKIA, NOKIA_BACK, nokiaDots } from '../parts/drivers'
import { fourLines, RING, SLIDE as SLIDER } from '../parts/more-controls'
import { clickTurn } from '../parts/hands'
import { DROPS } from '../parts/module-sensors'
import { KNOB } from '../parts/inputs'
import { calm, num, seen } from '../parts/live'
import { armTurn } from '../parts/movement'
import { CARD_OUT, cardList, LIST } from '../parts/spi-parts'
import { BLUE, COPPER, CREAM, FROST, GLOW, INK, LEAF, PLASTIC, RED, type Tones, YELLOW } from '../parts/palette'
import { BAND_COLOR, bandsOf } from '../parts/resistor-code'

/** A colour between two others */
const blend = (from: string, to: string, by: number) => '#' + [1, 3, 5].map(i => Math.round(parseInt(from.slice(i, i + 2), 16) * (1 - by) + parseInt(to.slice(i, i + 2), 16) * by).toString(16).padStart(2, '0')).join('')

/** What looks may do to one part on the table */
export interface Puppet {
  /** Turns a piece clockwise as seen from above */
  turn(piece: string, degrees: number): void
  sink(piece: string, by: number): void
  /** Moves a piece to the right, and towards you, in drawing units */
  slide(piece: string, by: number, down?: number): void
  show(piece: string, on: boolean): void
  tint(piece: string, color: string): void
  /** Lights a piece up. amount 0 to 1 */
  light(piece: string, color: string | Vector3, amount: number): void
  /** Light around a point of the drawing (drawing units), or around a piece */
  glow(at: number[] | string, color: string | Vector3, amount: number): void
  /** Strokes on the display, as in the drawing: "M x y h|v length" */
  strokes(lines: Stroke[]): void
}
/** `size`: how thick, in drawing units */
export interface Stroke { d: string; color: string; size?: number }
type Look = (p: Puppet, s: PartState, props: Record<string, PropValue>) => void

const LENS: Record<string, Tones> = { red: RED, yellow: YELLOW, green: LEAF, blue: BLUE, white: FROST }
const clamp = (v: number) => Math.min(1, Math.max(0, v))
/** A small light on a board: body colour, and its shine */
const lamp = (p: Puppet, name: string, on: number, green: boolean) => { p.light('state_' + name, green ? '#A8F5C4' : '#FFE28A', on); p.glow('state_' + name, green ? '#5BE38F' : '#FFC53D', on * .8) }
const redLamp = (p: Puppet, name: string, on: number) => { p.light('state_' + name, '#FF8A75', on); p.glow('state_' + name, '#FF4B36', on * .8) }
const reading = (v: number, places: number) => Math.min(99, Math.max(0, v)).toFixed(places).padStart(5, '0')

/** One light of a stick or a ring */
function shine(p: Puppet, s: PartState, i: number) {
  const c = pixel(s, i), top = s.broken ? 0 : Math.max(...c), mix = new Vector3(...(top > 0 ? c.map(v => Math.sqrt(v / top)) : [1, 1, 1]) as [number, number, number])
  p.light(`state_p${i}`, mix, top && .3 + .7 * Math.sqrt(top)); p.glow(`state_p${i}`, mix, Math.sqrt(top) * .9)
}

/** The name on a chip, for the bodies that many chips share */
export function printed(name: string, legs: number): Stroke {
  const size = .62, wide = (name.length * LETTER.x - DOT.x) * size
  return { d: letters(name, '', 5 * legs / 2 + 9 - wide / 2, 25 - 3 * DOT.y * size, name.length, size), color: CREAM, size: DOT.size * size }
}
export const LOOKS: Record<string, Look> = {
  hilo(p, s) { p.show('state_display', false); p.slide('state_knob', s.high ? SLIDE : 0); lamp(p, 'on', s.on ? 1 : 0, true) },
  clock(p, s) { p.show('state_slot', false); p.show('state_knob', false); p.strokes([{ d: PULSES, color: YELLOW[0], size: 1.8 }]); lamp(p, 'on', clamp(num(s.on)), true) },
  switches8(p, s) {
    p.strokes(BITS.flatMap(i => [{ d: `M${bitX(i)} ${26 - (s[`d${i}`] ? FLIP : 0)}v4`, color: YELLOW[0], size: 6 }, { d: `M${bitX(i) - .8} 6.2h1.6`, color: s[`on${i}`] ? '#A8F5C4' : '#4F7A64', size: 4.4 }]))
  },
  ledbar(p, s, props) {
    const c = String(props.color) in LENS ? String(props.color) as keyof typeof GLOW : 'red', on = (n: number) => s.broken && !seen(s[`b${n}`]) ? 0 : clamp(seen(s[`b${n}`])), body = LENS[c][2]
    // Each bar is one thick stroke: the ends reach half a width further
    p.strokes(Array.from({ length: BAR.n }, (_, i) => ({ d: `M${BAR.x(i + 1)} ${BAR.y + BAR.w / 2}v${BAR.h - BAR.w}`, color: blend(body, GLOW[c], on(i + 1)), size: BAR.w })))
    for (let n = 1; n <= BAR.n; n++) p.glow([BAR.x(n), 25, 26], GLOW[c], on(n) * .12)
  },
  uno(p, s) { for (const n of ['ON', 'L', 'TX', 'RX']) lamp(p, n, seen(s[n === 'ON' ? 'on' : n]), n === 'ON') },
  esp32(p, s) { lamp(p, 'ON', seen(s.on), true); const on = seen(s.L); p.light('state_L', '#C9DBFF', on); p.glow('state_L', '#4F8DFF', on * .8) },
  lcd1602(p, s) {
    const lit = !!s.light && !s.broken
    p.light('state_screen', BLUE[0], lit ? 1 : 0); p.strokes([{ d: s.broken ? '' : lcdText(s), color: lit ? CREAM : blend(BLUE[2], CREAM, .3), size: DOT.size }])
  },
  oled(p, s) { p.strokes([{ d: s.broken ? '' : oledDots(s), color: s.dim ? blend(PLASTIC[2], CREAM, .5) : CREAM, size: 1 }]) },
  sevenseg(p, s) {
    p.strokes(Object.entries(BARS).map(([id, d]) => ({ d, on: s.broken ? 0 : clamp(seen(s[id])) })).filter(b => b.on > .02).map(b => ({ d: b.d, color: blend(PLASTIC[1], GLOW.red, b.on), size: BAR_SIZE })))
  },
  switch(p, s) { p.slide('state_knob', s.right ? 13 : 0) },
  pir(p, s) { p.show('state_move', !!s.move) },
  soil(p, s) { const wet = clamp(num(s.wet)); p.show('state_wet', wet > .5); p.tint('state_soil', blend(COPPER[0], '#4A2E16', wet)) },
  gas(p, s) { p.show('state_gas', num(s.gas) > .25); lamp(p, 'on', s.on ? 1 : 0, true) },
  lm35(p, s) { p.glow([20, 20, 14], GLOW.red, clamp(num(s.temp) / 100) * .3) },
  l298n(p, s) { lamp(p, 'on', s.on ? 1 : 0, true) },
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
  speaker(p, s) { p.show('state_sound', num(s.loud) > .01) },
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
  siggen(p, s) {
    const on = !!s.on, green = '#A8F5C4'
    p.strokes([{ d: hertz(num(s.hz, 1000)), color: green }, { d: picture(num(s.shape), !!s.cut), color: on ? YELLOW[0] : YELLOW[2] }]); lamp(p, 'output', on ? 1 : 0, true); lamp(p, 'cut', s.cut ? 1 : 0, false)
  },
  wordgen(p, s) {
    const on = !!s.on && !s.broken; p.strokes([{ d: on ? stepText(num(s.step)) : '', color: YELLOW[0], size: 2 }])
    for (const i of DATA) lamp(p, `d${i}`, on && num(s.data) >> i & 1 ? 1 : 0, true); lamp(p, 'clk', on && s.clk ? 1 : 0, false)
  },
  keypad(p, s) { for (const k of PAD) p.sink('state_' + k.id, s[k.id] ? .25 : 0) },
  remote(p, s) {
    for (const k of BUTTONS) p.sink('state_' + k.id, s[k.id] ? .22 : 0)
    const on = s.send ? 1 : 0; p.show('state_send', !!on); p.light('state_eye', GLOW.red, on * .8); p.glow('state_eye', GLOW.red, on)
  },
  lcd16(p, s) {
    const lit = s.broken ? 0 : seen(s.light), back = blend(BLUE[2], BLUE[0], lit)
    p.light('state_screen', BLUE[0], lit); p.strokes([{ d: s.broken ? '' : lcdText(s, LCD16_AT), color: blend(back, CREAM, clamp(num(s.ink)) * (.3 + .7 * lit)), size: DOT.size }])
  },
  neopixel(p, s) {
    PIXELS.forEach((_, i) => shine(p, s, i))
  },
  matrix(p, s) { p.strokes([{ d: s.broken ? '' : gridDots(s), color: blend(PLASTIC[1], GLOW.red, .45 + .55 * seen(s.bright)), size: GRID.size }]) },
  stepper(p, s) { p.turn('state_shaft', num(s.angle) % 360); for (const n of [1, 2, 3, 4]) redLamp(p, `c${n}`, s[`c${n}`] ? calm() ? .6 : 1 : 0) },
  joystick(p, s) { p.slide('state_stick', ...leaning(s)); p.sink('state_stick', s.down ? .3 : 0) },
  fourdigit(p, s) { p.strokes([{ d: s.broken ? '' : fourDigits(s), color: blend(PLASTIC[1], GLOW.red, .5 + .5 * seen(s.bright)), size: DIGIT_SIZE }]) },
  rtc(p, s) { redLamp(p, 'on', s.on ? 1 : 0) },
  sdcard(p, s) { p.slide('state_card', s.card === false || s.card === 0 ? CARD_OUT : 0); p.strokes([{ d: s.broken ? '' : cardList(s), color: INK, size: DOT.size * LIST.size }]) },
  rfid(p, s) { redLamp(p, 'on', s.on ? 1 : 0); for (const id of ['card', 'tag'] as const) { p.slide('state_' + id, ...held(s, id)); p.sink('state_' + id, s[id] ? -1.6 : 0) } },
  encoder(p, s) { p.turn('state_knob', clickTurn(s.pos)); p.sink('state_knob', s.down ? .3 : 0) },
  touch(p, s) { p.show('state_touch', !!s.touch); lamp(p, 'on', s.on ? 1 : 0, true) },
  sound(p, s) { p.show('state_loud', num(s.loud) > .02); lamp(p, 'on', s.on ? 1 : 0, true) },
  ds18b20(p, s) { p.glow([30, 20, 14], GLOW.red, clamp(num(s.temp) / 100) * .3) },
  thermistor(p, s) { p.glow([30, 20, 14], GLOW.red, clamp(num(s.temp) / 100) * .3) },
  lightmeter(p, s) { p.glow([40, 25, 24], '#FFC53D', clamp(Math.log10(Math.max(1, num(s.lux))) / 5) * .4) },
  magnet(p, s) { p.show('state_magnet', !!s.near); lamp(p, 'on', s.on ? 1 : 0, true) },
  vibration(p, s) { p.show('state_shake', !!s.shake); lamp(p, 'on', s.on ? 1 : 0, true) },
  pulse(p, s) { p.show('state_finger', !!s.finger); const b = s.finger ? clamp(num(s.beat)) : 0; p.light('state_heart', '#FF8A75', b); p.glow('state_heart', '#FF4B36', b * .8) },
  water(p, s) { const n = Math.ceil(clamp(num(s.level)) * 5 - .01); for (let i = 0; i < 5; i++) p.show(`state_w${i}`, i < n) },
  force(p, s) { const g = clamp(num(s.grams) / 1000); p.show('state_press', g > 0); p.sink('state_press', g * .3) },
  gps(p, s) { redLamp(p, 'on', s.on ? 1 : 0) },
  loadcell(p, s) { p.show('state_weight', num(s.grams) > 0); p.sink('state_plate', clamp(num(s.grams) / 5000) * .4); p.sink('state_weight', clamp(num(s.grams) / 5000) * .4) },
  slidepot(p, s) { p.slide('state_knob', clamp(num(s.turn, .5)) * SLIDER) },
  dip(p, s) { for (let i = 1; i <= 8; i++) p.slide(`state_s${i}`, 0, s[`s${i}`] ? -9 : 0) },
  lcd2004(p, s) {
    const lit = !!s.light && !s.broken
    p.light('state_screen', BLUE[0], lit ? 1 : 0); p.strokes([{ d: s.broken ? '' : fourLines(s), color: lit ? CREAM : blend(BLUE[2], CREAM, .3), size: DOT.size }])
  },
  nema(p, s) { p.turn('state_shaft', num(s.angle) % 360) },
  pca9685(p, s) { redLamp(p, 'on', s.on ? 1 : 0) },
  nokia(p, s) { const lit = s.broken ? 0 : clamp(num(s.light)); p.light('state_screen', NOKIA_BACK[1], lit); p.strokes([{ d: s.broken ? '' : nokiaDots(s), color: INK, size: NOKIA.size }]) },
  neoring(p, s) { RING.forEach((_, i) => shine(p, s, i)) },
  flame(p, s) { const f = clamp(num(s.fire)); p.show('state_fire', f > .02); p.glow('state_fire', '#FF9A3D', f); lamp(p, 'on', s.on ? 1 : 0, true) },
  rain(p, s) { const w = clamp(num(s.wet)); DROPS.forEach((_, i) => p.show(`state_drop${i}`, w * DROPS.length > i + .16)); lamp(p, 'on', s.on ? 1 : 0, true) },
  tilt(p, s) { const { deg, steep } = downhill(s); p.turn('state_arrow', deg); p.show('state_arrow', steep > .02) },
  bluetooth(p, s) {
    for (const k of PHONE) p.sink('state_' + k.id, s[k.id] ? .2 : 0)
    const on = s.on && !s.broken ? 1 : 0; redLamp(p, 'on', on); p.show('state_air', !!on); p.strokes([{ d: phoneText(s), color: CREAM, size: DOT.size * PHONE_SIZE }])
  },
}
LOOKS.pmos = LOOKS.nmos
LOOKS.esp8266 = LOOKS.esp32
LOOKS.esp32s3 = LOOKS.esp32c3 = (p, s) => {
  lamp(p, 'ON', seen(s.on), true); const c = pixel(s, 0), top = Math.max(...c), on = seen(s.L), mix = new Vector3(...(top > 0 ? c.map(v => Math.sqrt(v / top)) : [1, 1, 1]) as [number, number, number])
  p.light('state_L', mix, on); p.glow('state_L', mix, on * .8)
}
LOOKS.nano = LOOKS.mega = LOOKS.uno
