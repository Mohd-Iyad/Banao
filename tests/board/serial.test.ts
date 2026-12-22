import { expect, test } from 'vitest'
import { MS, bench } from './harness'

const bytes = (text: string) => new TextEncoder().encode(text)
/** Real speed of a 9600 setting on a 16 MHz chip: 9615 bits a second, 10 bits a byte */
const CHAR = 16_640

test('prints at 9600 baud', () => {
  const b = bench('print')
  b.run(1000)
  expect(b.text.startsWith('n=0\r\nn=1\r\nn=2\r\n')).toBe(true)
  expect(b.serial.length).toBeGreaterThan(955)
  expect(b.serial.length).toBeLessThanOrEqual(962)
  const gaps = b.serial.slice(10, 200).map((s, i) => s.cycle - b.serial[i + 9].cycle)
  expect(gaps.every(g => g === CHAR)).toBe(true)
})

test('a sketch that prints too fast waits for the serial port', () => {
  const b = bench('flood')
  b.run(1200)
  const [sent, time] = b.text.split('\n')
  expect(sent).toHaveLength(960)
  expect(Math.abs(Number(time) - (960 * CHAR) / MS)).toBeLessThan(3)
})

test('reads numbers with parseInt', () => {
  const b = bench('parse')
  b.run(20)
  b.uno.serialIn(bytes('12 -345\n'))
  b.run(200)
  b.uno.serialIn(bytes('7,8'))
  b.run(300)
  expect(b.text).toBe('ready\r\n-333\r\n15\r\n')
})

test('echoes 60 bytes sent in one go, losing none', () => {
  const b = bench('echo')
  b.run(5)
  const text = 'The quick brown fox jumps over the lazy dog, then does it...'
  b.uno.serialIn(bytes(text))
  b.run(100)
  expect(b.text).toBe(text)
})

test('bytes sent before Serial.begin wait for it', () => {
  const b = bench('echo')
  b.uno.serialIn(bytes('early'))
  b.run(20)
  expect(b.text).toBe('early')
})

test('without Serial.begin nothing arrives, and the sketch goes on', () => {
  const b = bench('nobegin')
  b.run(20)
  expect(b.serial).toHaveLength(0)
  expect(b.edges['13'].length).toBeGreaterThan(2)
})

test('Serial.begin takes over pin 1 and rests high', () => {
  const b = bench('echo')
  b.run(5)
  expect(b.edges['1']).toMatchObject([{ mode: 'output', high: true }])
})
