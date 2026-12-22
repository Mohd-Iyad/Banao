import { expect, test } from 'vitest'
import { createUno } from '../../src/sim/board/uno'
import { MS, bench, program } from './harness'

const quiet = { onPin() {}, readVolts: () => 0, onSerial() {} }

test('reset starts the sketch again, lets go of the pins and keeps the clock going', () => {
  const b = bench('blink')
  b.run(500)
  expect(b.edges['13'].at(-1)).toMatchObject({ mode: 'output', high: true })
  const at = b.uno.cycle
  b.uno.reset()
  expect(b.uno.cycle).toBe(at)
  expect(b.uno.pc).toBe(0)
  expect(b.edges['13'].at(-1)).toEqual({ mode: 'input', high: false, cycle: at })
  b.run(1010)
  expect(b.edges['13'].slice(-3).map(e => e.high)).toEqual([false, true, false])
})

test('reset from inside a host call is safe', () => {
  let resets = 0
  const uno = createUno({ ...quiet, onPin(pin, drive) { if (pin === '13' && drive.high && resets < 3) { resets++; uno.reset() } } })
  uno.load(program('blink'))
  uno.runUntil(100 * MS)
  expect(resets).toBe(3)
  expect(uno.cycle).toBeGreaterThanOrEqual(100 * MS)
})

test('EEPROM keeps its values across a reset and is empty after a new program', () => {
  const b = bench('eeprom')
  b.run(20)
  b.uno.reset()
  b.run(20)
  b.uno.reset()
  b.run(20)
  // An erased byte is 255, and 255 + 1 is 0
  expect(b.text).toBe('0\r\n1\r\n2\r\n')
  b.uno.load(program('eeprom'))
  b.run(20)
  expect(b.text).toBe('0\r\n1\r\n2\r\n0\r\n')
})

test('the watchdog resets a stuck sketch', () => {
  const b = bench('watchdog')
  b.run(800)
  expect(b.text).toBe('start\r\n'.repeat(4))
  const on = b.edges['13'].filter(e => e.high)
  expect((on[1].cycle - on[0].cycle) / MS).toBeCloseTo(256, -1)
})

test('I2C and SPI without anything connected do not hang', () => {
  const b = bench('buses')
  b.run(1500)
  expect(b.text).toBe('2\r\n0\r\n0\r\n')
})

test('programs that make no sense neither crash nor hang', () => {
  let seed = 7
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) >>> 24
  const junk = Array.from({ length: 12 }, () => Uint8Array.from({ length: 0x8000 }, random))
  const jumpToEnd = new Uint8Array([0x0c, 0x94, 0xff, 0x3f]) // jmp to the last word, then off the end
  const stackAtZero = new Uint8Array([0x1d, 0xbe, 0x1e, 0xbe, 0x08, 0x95])
  for (const code of [new Uint8Array(0), new Uint8Array(0x8000).fill(0xff), new Uint8Array(0x8000), jumpToEnd, stackAtZero, new Uint8Array(0x20000).fill(0x5a), ...junk]) {
    const uno = createUno(quiet)
    uno.load(code)
    for (let to = 0; to <= 20 * MS; to += 5000) {
      uno.runUntil(to)
      expect(uno.cycle).toBeGreaterThanOrEqual(to)
      expect(uno.cycle).toBeLessThan(to + 20)
      expect(uno.pc).toBeLessThan(0x8000)
    }
  }
})

test('stop() ends runUntil at once', () => {
  const uno = createUno({ ...quiet, onPin(pin, drive) { if (pin === '13' && drive.high) uno.stop() } })
  uno.load(program('blink'))
  uno.runUntil(5000 * MS)
  expect(uno.cycle).toBeLessThan(1 * MS)
  uno.runUntil(uno.cycle + 100)
  expect(uno.cycle).toBeLessThan(1 * MS)
})

test('every pin reports only real changes', () => {
  const b = bench('tonemix')
  b.run(200)
  for (const [pin, edges] of Object.entries(b.edges)) {
    edges.reduce((before, e) => {
      expect(`${e.mode} ${e.high}`, pin).not.toBe(`${before.mode} ${before.high}`)
      expect(e.cycle, pin).toBeGreaterThanOrEqual(before.cycle)
      return e
    }, { mode: 'input' as string, high: false, cycle: 0 })
  }
})

test('is faster than a real board', () => {
  const uno = createUno(quiet)
  uno.load(program('blink'))
  uno.runUntil(1000 * MS)
  const start = performance.now()
  uno.runUntil(4000 * MS)
  expect(3000 / (performance.now() - start)).toBeGreaterThan(1)
})
