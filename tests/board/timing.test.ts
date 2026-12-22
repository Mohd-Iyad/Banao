import { describe, expect, test } from 'vitest'
import { MS, bench, pulses, wave } from './harness'

test('Blink changes every 1000 ms', () => {
  const b = bench('blink')
  b.run(6500)
  const led = b.edges['13'].slice(1) // the first change is pinMode
  expect(led.map(e => e.high)).toEqual([true, false, true, false, true, false, true])
  for (let i = 1; i < led.length; i++) expect(Math.abs((led[i].cycle - led[i - 1].cycle) / MS - 1000)).toBeLessThan(1)
})

describe('analogWrite', () => {
  for (const value of [0, 1, 64, 128, 255]) {
    test(`value ${value}`, () => {
      const b = bench('pwm')
      b.run(20)
      b.uno.serialIn(new Uint8Array([value]))
      b.run(120)
      const from = b.uno.cycle - 100 * MS, to = b.uno.cycle
      for (const [pins, hz, duty] of [[['3', '9', '10', '11'], 490.196, value / 255], [['5', '6'], 976.5625, (value + 1) / 256]] as const) {
        for (const pin of pins) {
          const w = wave(b.edges[pin], from, to)
          if (value === 0 || value === 255) expect([w.duty, w.changes]).toEqual([value / 255, 0])
          else {
            expect(w.duty).toBeCloseTo(duty, 5)
            expect(w.hz).toBeCloseTo(hz, 1)
          }
        }
      }
    })
  }
})

test('millis and micros after 10 s', () => {
  const b = bench('millis')
  b.run(10_050)
  const last = b.text.trim().split('\r\n').at(-1)!.split(' ').map(Number)
  expect(last[0]).toBe(10_000)
  const printed = b.serial.at(-1)!.cycle / 16
  expect(Math.abs(last[1] - printed)).toBeLessThan(2500) // printing takes a moment
})

test('tone: 440 Hz, noTone, then 1000 Hz for 200 ms', () => {
  const b = bench('tone')
  b.run(1000)
  const first = wave(b.edges['8'], 10 * MS, 490 * MS)
  expect(Math.abs(first.hz / 440 - 1)).toBeLessThan(0.01)
  expect(first.duty).toBeCloseTo(0.5, 2)
  expect(wave(b.edges['8'], 505 * MS, 595 * MS)).toEqual({ duty: 0, hz: 0, changes: 0 })
  const second = wave(b.edges['8'], 605 * MS, 795 * MS)
  expect(Math.abs(second.hz / 1000 - 1)).toBeLessThan(0.01)
  expect(wave(b.edges['8'], 805 * MS, 1000 * MS)).toEqual({ duty: 0, hz: 0, changes: 0 })
})

test('tone, servo and PWM at the same time', () => {
  const b = bench('tonemix')
  b.run(500)
  expect(Math.abs(wave(b.edges['8'], 20 * MS, 500 * MS).hz / 440 - 1)).toBeLessThan(0.01)
  expect(wave(b.edges['5'], 20 * MS, 500 * MS).duty).toBeCloseTo(129 / 256, 3)
  const servo = wave(b.edges['9'], 20 * MS, 500 * MS)
  expect(servo.hz).toBeCloseTo(50, 0)
  expect(servo.duty * 20_000).toBeGreaterThan(1460)
  expect(servo.duty * 20_000).toBeLessThan(1485)
})

test('Servo: 0, 90 and 180 degrees give 544, 1472 and 2400 us at 50 Hz', () => {
  const b = bench('servo')
  b.run(700)
  expect(wave(b.edges['9'], 0, 600 * MS).hz).toBeCloseTo(50, 0)
  const widths = pulses(b.edges['9'])
  for (const [at, us] of [[4, 544], [14, 1472], [24, 2400]]) expect(Math.abs(widths[at] - us)).toBeLessThan(4)
  expect(new Set(widths.map(w => [544, 1472, 2400].findIndex(us => Math.abs(w - us) < 4)))).toEqual(new Set([0, 1, 2]))
})
