// Python programs from end to end: the official MicroPython on the simulated ESP32, in a circuit
import { expect, test } from 'vitest'
import { readTrace } from '../../src/python/trace'
import { circuit, run } from '../sim/kit'
import { python } from './py'

test('a light, a button, a knob and a question', async () => {
  const p = circuit({ u: 'esp32', b: 'button', k: 'potentiometer' }, ['u:18 - b:1a', 'b:2a - u:GND.1', 'k:GND - u:GND.1', 'k:VCC - u:3V3', 'k:SIG - u:34'])
  const w = await python(p, 'from machine import Pin, ADC\nfrom time import sleep_ms\nled = Pin(4, Pin.OUT)\nbutton = Pin(18, Pin.IN, Pin.PULL_UP)\npot = ADC(Pin(34), atten=ADC.ATTN_11DB)\nprint(pot.read())\nname = input("Name? ")\nprint("Hi", name)\nwhile True:\n    led.value(not button.value())\n    sleep_ms(5)\n', { controls: { 'k.turn': 1 } })
  run(w, 0.2); let f = w.frame(); expect(f.serial).toBe('4095\r\nName? '); expect(f.t).toBeCloseTo(0.2, 2)
  w.serial('Ana\n'); run(w, 0.1); f = w.frame(); expect(f.serial).toBe('Ana\r\nHi Ana\r\n'); expect(f.pins['4']?.high).toBeFalsy()
  w.control('b', 'down', true); run(w, 0.05); f = w.frame(); expect(f.pins['4']?.high).toBeTruthy(); expect(f.faults).toEqual([])
}, 60_000)

test('after the end the Serial monitor is a place to try Python, and Restart starts the program again', async () => {
  const w = await python(circuit({ u: 'esp32' }, []), 'print("one")\n'); run(w, 0.3); let said = w.frame().serial; expect(said).toMatch(/^one\r\nMicroPython v1\.29\.0 .*\r\n.*\r\n>>> $/)
  w.serial('2 + 3\n'); run(w, 0.1); said = w.frame().serial; expect(said).toBe('2 + 3\r\n5\r\n>>> ')
  w.serial('import machine; machine.reset()\n'); run(w, 1.5); expect(w.frame().serial).toContain('one\r\n')
}, 60_000)

test('a program that only looks at the clock and a pin does not keep the computer busy', async () => {
  const w = await python(circuit({ u: 'esp32', b: 'button' }, ['u:18 - b:1a', 'b:2a - u:GND.1']), 'from machine import Pin\nimport time\nb = Pin(18, Pin.IN, Pin.PULL_UP); led = Pin(4, Pin.OUT); t = time.ticks_ms(); on = 0\nwhile True:\n    if time.ticks_diff(time.ticks_ms(), t) >= 100:\n        t = time.ticks_add(t, 100); on = not on; led.value(on); print(time.ticks_ms(), b.value())\n')
  const from = performance.now(); run(w, 3); const took = performance.now() - from, rows = w.frame().serial.trim().split('\r\n').map(r => +r.split(' ')[0]); console.log('3 seconds took', took.toFixed(0), 'ms')
  expect(rows.length).toBeGreaterThan(28); expect(rows.length).toBeLessThan(31); for (let i = 1; i < rows.length; i++) expect(Math.abs(rows[i] - rows[i - 1] - 100)).toBeLessThan(3)
}, 60_000)

const WRONG: [name: string, code: string, title: RegExp][] = [
  ['a name', 'import time\nled = Pin(2, 1)\n', /^Line 2 does not know the name Pin/], ['an indent', 'x = 1\n  y = 2\n', /^Line 2 does not start at the right place/], ['a missing indent', 'while True:\nprint(1)\n', /^Line 2 does not start at the right place/],
  ['a colon', 'x = 1\nif x == 1\n    print(x)\n', /^Line 2 needs a : at the end/], ['C++', 'int x = 5;\n', /^Line 1 is not written in Python/], ['a module', 'import nothing\n', /^Line 1 asks for nothing/], ['a name in a module', 'from machine import Pim\n', /^Line 1 cannot get Pim/],
  ['a part of a pin', 'from machine import Pin\nPin(2, Pin.OUT).high()\n', /^Line 2 uses \.high/], ['text and a number', 'n = 5\nprint("n: " + n)\n', /^Line 2 (mixes|has a value of the wrong kind)/], ['a list', 'a = [1]\nprint(a[3])\n', /^Line 2 asks for a place/], ['zero', 'print(1 / 0)\n', /^Line 1 divides by 0/],
  ['a dictionary', 'd = {}\nprint(d["a"])\n', /^Line 2 asks for a name that is not/], ['I2C', 'from machine import I2C, Pin\ni = I2C(0, scl=Pin(22), sda=Pin(21))\ni.writeto(0x3c, b"1")\n', /^Line 3 talks to a part on I2C/], ['a number', 'int("x")\n', /^Line 1 has a number/], ['a file', 'open("a.txt")\n', /^Line 1 wants to open a file/],
  ['a pin', 'from machine import Pin\nPin(77)\n', /^Line 2 uses a pin that the board does not have/], ['an input pin', 'from machine import Pin\nPin(34, Pin.OUT)\n', /^Line 2 uses a pin that can only listen/], ['arguments', 'def f(a):\n    return a\nf(1, 2)\n', /^Line 3 gives 2 values/], ['memory', 'x = bytearray(9000000)\n', /^Line 1 needs more memory/],
]
test.each(WRONG)('a mistake with %s gets plain words', async (_, code, title) => {
  const w = await python(circuit({ u: 'esp32' }, []), code); run(w, 0.4); const said = w.frame().serial, p = readTrace(said, code); expect(`${p?.title} | ${said.slice(0, 300)}`).toMatch(title)
}, 60_000)
