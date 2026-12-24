import { expect, test } from 'vitest'
import { PARTS } from '../../src/parts'
import type { PartState } from '../../src/parts/def'
import { LCD_AT } from '../../src/parts/displays'
import { gridDots, LCD16_AT } from '../../src/parts/more-lights'
import { LETTER, letters } from '../../src/parts/letters'
import { downhill, fourDigits } from '../../src/parts/gear'
import { digits } from '../../src/parts/digits'

/** Stands in for a drawn part: remembers the attributes of every named piece and has nothing else to change */
function drawn(type: string) {
  const def = PARTS[type], pieces = new Map<string, Map<string, string>>()
  for (const m of def.draw({}).matchAll(/class="([^"]+)"/g)) pieces.set(m[1], new Map())
  const els = new Map([...pieces].map(([c, a]) => [c, { getAttribute: (n: string) => a.get(n) ?? null, setAttribute: (n: string, v: string) => void a.set(n, v) }]))
  const g = { querySelector: (s: string) => els.get(s.slice(1)) ?? null, contains: () => true } as unknown as SVGGElement
  return { live: (s: PartState) => def.live!(g, s, {}), get: (cls: string, attr = 'opacity') => pieces.get(cls)!.get(attr) }
}

test('an LED looks as bright as the eye would see it, and goes dark when it is damaged', () => {
  const d = drawn('led')
  d.live({ bright: .25 }); expect(d.get('p-glow')).toBe('0.5'); expect(d.get('p-scorch')).toBe('0')
  d.live({ bright: 1, broken: true }); expect(d.get('p-glow')).toBe('0'); expect(d.get('p-scorch')).toBe('1')
})

test('controls and moving pieces follow the state', () => {
  const pot = drawn('potentiometer'); pot.live({ turn: 0 }); expect(pot.get('p-knob', 'transform')).toBe('rotate(-135 40 35)'); pot.live({ turn: 1 }); expect(pot.get('p-knob', 'transform')).toBe('rotate(135 40 35)')
  const servo = drawn('servo'); servo.live({ angle: 180 }); expect(servo.get('p-horn', 'transform')).toBe('rotate(-90 136 50)')
  const button = drawn('button'); button.live({ down: true }); expect(button.get('p-pressed')).toBe('1')
  const relay = drawn('relay'); relay.live({ on: true }); expect(relay.get('p-arm', 'transform')).toBe('rotate(-19 74 56)')
  const uno = drawn('uno'); uno.live({ on: true, L: 1, TX: 0, RX: false }); expect(['p-ON', 'p-L', 'p-TX', 'p-RX'].map(c => uno.get(c))).toEqual(['1', '1', '0', '0'])
  const supply = drawn('supply'); supply.live({ volts: 12.34, amps: .5, limiting: true }); expect(supply.get('p-volts', 'd')).toBe(digits('12.34', 24, 24, 21)); expect(supply.get('p-limit')).toBe('1')
  supply.live({ volts: 5, on: false }); expect(supply.get('p-volts', 'd')).toBe(digits('00.00', 24, 24, 21)); supply.live({ volts: 5, on: true }); expect(supply.get('p-volts', 'd')).toBe(digits('05.00', 24, 24, 21))
})

test('the new displays and switches follow the state', () => {
  const lcd = drawn('lcd1602'); lcd.live({ text: 'Hi'.padEnd(32), glyphs: '', light: 1 }); expect(lcd.get('p-text', 'd')).toBe(letters('Hi', '', LCD_AT[0], LCD_AT[1])); expect(lcd.get('p-light')).toBe('1')
  lcd.live({ text: 'Hi', glyphs: '', light: 0 }); expect(lcd.get('p-light')).toBe('0'); expect(Number(lcd.get('p-text'))).toBeLessThan(.5)
  const seg = drawn('sevenseg'); seg.live({ a: 1, b: .25, dp: 0 }); expect(['p-a', 'p-b', 'p-dp'].map(c => seg.get(c))).toEqual(['1', '0.5', '0'])
  const sw = drawn('switch'); sw.live({ right: true }); expect(sw.get('p-knob', 'transform')).toBe('translate(13 0)')
  const pir = drawn('pir'); pir.live({ move: true }); expect(pir.get('p-move')).toBe('1')
})

test('the letters of the screen are made of the right dots', () => {
  expect(letters('-', '', 0, 0)).toBe('M0.0 7.8h8.4')
  expect(letters('\uE001', '0'.repeat(8) + 'V000000H', 0, 0)).toBe('M0.0 0.0h8.4M0.0 18.2h0.0M8.4 18.2h0.0')
  expect(letters(' '.repeat(16) + '-', '', 0, 0)).toBe(`M0.0 ${(7.8 + LETTER.y).toFixed(1)}h8.4`)
  for (let c = 33; c < 127; c++) expect(letters(String.fromCharCode(c), '', 0, 0), String.fromCharCode(c)).not.toBe('')
  expect(letters('° →█', '', 0, 0)).not.toMatch(/NaN/)
})

test('missing or damaged numbers never reach the drawing', () => {
  for (const type of Object.keys(PARTS).filter(t => PARTS[t].live)) for (const v of [undefined, NaN, Infinity, 'x']) {
    const d = drawn(type); d.live(Object.fromEntries(PARTS[type].stateKeys.map(k => [k, v])) as PartState)
    for (const c of ['p-glow', 'p-lit', 'p-knob', 'p-horn', 'p-fan', 'p-volts', 'p-sound', 'p-text', 'p-light', 'p-wet', 'p-gas', 'p-warm', 'p-a', 'p-stick', 'p-bars', 'p-card', 'p-tilt', 'p-loud', 'p-fire', 'p-touch']) for (const a of ['opacity', 'transform', 'd', 'color']) { let got; try { got = d.get(c, a) } catch { continue } expect(got ?? '').not.toMatch(/NaN|Infinity|undefined/) }
  }
})

test('the parts with a library of their own show what they do', () => {
  const pad = drawn('keypad'); pad.live({ k5: true }); expect(pad.get('p-k5')).toBe('1'); expect(pad.get('p-k6')).toBe('0')
  const far = drawn('remote'); far.live({ kOK: true, send: true }); expect([far.get('p-kOK'), far.get('p-light'), far.get('p-send')]).toEqual(['1', '1', '1']); far.live({}); expect(far.get('p-send')).toBe('0')
  const lcd = drawn('lcd16'); lcd.live({ text: 'I', ink: 1, light: 1 }); expect(lcd.get('p-text', 'd')).toBe(letters('I', '', ...LCD16_AT)); expect(lcd.get('p-text')).toBe('1'); lcd.live({ text: 'I', ink: 0, light: 1 }); expect(lcd.get('p-text')).toBe('0')
  const strip = drawn('neopixel'); strip.live({ rgb: 'ff0000' + '000000'.repeat(7) }); expect(strip.get('p-0', 'color')).toBe('#ff0000'); expect(strip.get('p-0')).toBe('1'); expect(strip.get('p-1')).toBe('0'); strip.live({ rgb: 'nonsense' }); expect(strip.get('p-0')).toBe('0')
  const dots = drawn('matrix'), rows = '81' + '00'.repeat(7); dots.live({ rows, bright: 1 }); expect(dots.get('p-dots', 'd')).toBe(gridDots({ rows })); expect(gridDots({ rows })).toBe('M24.5 60.5h.01M115.5 60.5h.01'); dots.live({ rows, bright: 1, broken: true }); expect(dots.get('p-dots', 'd')).toBe('')
  const step = drawn('stepper'); step.live({ angle: 450, c2: true }); expect(step.get('p-shaft', 'transform')).toBe('rotate(90 206 75)'); expect(step.get('p-c1')).toBe('0'); expect(step.get('p-c2')).not.toBe('0')
  const phone = drawn('bluetooth'); phone.live({ on: true, said: 'Hi', kF: true }); expect(phone.get('p-kF')).toBe('1'); expect(phone.get('p-on')).toBe('1'); expect(phone.get('p-said', 'd')).toMatch(/^M/)
})

test('the stick, the digits, the cards and the arrow follow the state', () => {
  const joy = drawn('joystick'); joy.live({ x: 1, y: .5, down: true }); expect(joy.get('p-stick', 'transform')).toBe('translate(15 0)'); expect(joy.get('p-press')).toBe('1'); joy.live({ x: .5, y: 0 }); expect(joy.get('p-stick', 'transform')).toBe('translate(0 -15)')
  const num = drawn('fourdigit'); num.live({ segs: '06000000', bright: 1 }); expect(num.get('p-bars', 'd')).toBe('M85 34.5v12M85 51.5v12'); expect(fourDigits({ segs: '00800000' })).toBe('M123.5 42h.01M123.5 56h.01'); num.live({ segs: 'ffffffff', bright: 1, broken: true }); expect(num.get('p-bars', 'd')).toBe('')
  const reader = drawn('rfid'); reader.live({ card: true, on: true }); expect(reader.get('p-card', 'transform')).toBe('translate(-153 12)'); expect(reader.get('p-tag', 'transform')).toBe('translate(0 0)'); expect(reader.get('p-on')).toBe('1')
  const tilt = drawn('tilt'); tilt.live({ side: 0, front: 0 }); expect(tilt.get('p-tilt')).toBe('0'); tilt.live({ side: 0, front: 90 }); expect(tilt.get('p-tilt')).toBe('1'); expect(downhill({ side: 0, front: 90 })).toEqual({ deg: 90, steep: 1 }); expect(downhill({ side: 45, front: 0 }).deg).toBe(0)
})
