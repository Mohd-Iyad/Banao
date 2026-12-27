// Python on the simulated ESP32-S3 and ESP32-C3: their own official MicroPython, with parts and with the Wi-Fi
import { describe, expect, test } from 'vitest'
import { circuit, run } from '../sim/kit'
import { python } from './py'

const BOARDS = {
  esp32s3: { name: 'ESP32S3', light: 48, out: '5', out2: '6', in: '4', knob: '1' },
  esp32c3: { name: 'ESP32C3', light: 8, out: '1', out2: '3', in: '10', knob: '0' },
} as const, enc = new TextEncoder()
type W = Awaited<ReturnType<typeof python>>
const go = (w: W, seconds: number) => { run(w, seconds); const f = w.frame(); expect(f.faults).toEqual([]); return f }
const until = (w: W, words: string, seconds: number) => { let said = ''; for (let t = 0; t < seconds && !said.includes(words); t += .1) said += go(w, .1).serial; return said }

describe.each(Object.keys(BOARDS) as (keyof typeof BOARDS)[])('%s', board => {
  const B = BOARDS[board]
  test('a button, a knob, a question, and its own light', async () => {
    const w = await python(circuit({ u: board, b: 'button', k: 'potentiometer' }, [`u:${B.in} - b:1a`, 'b:2a - u:GND.1', 'k:GND - u:GND.1', 'k:VCC - u:3V3', `k:SIG - u:${B.knob}`]), `import sys
from machine import Pin, ADC
from neopixel import NeoPixel
from time import sleep_ms
button = Pin(${B.in}, Pin.IN, Pin.PULL_UP); led = Pin(${B.out}, Pin.OUT)
print(sys.implementation._machine)
print(ADC(Pin(${B.knob}), atten=ADC.ATTN_11DB).read_uv() // 100000)
own = NeoPixel(Pin(${B.light}), 1); own[0] = (0, 90, 255); own.write()
print("Hi", input("Name? "))
while True:
    led.value(not button.value())
    sleep_ms(5)
`, { controls: { 'k.turn': .5 } })
    let f = go(w, .3); expect(f.serial).toContain(B.name); expect(f.serial).toContain('16\r\nName? '); expect(f.parts.u.rgb).toBe('005aff')
    w.serial('Ana\n'); f = go(w, .1); expect(f.serial).toBe('Ana\r\nHi Ana\r\n'); expect(f.pins[B.out]?.high).toBeFalsy(); w.control('b', 'down', true); expect(go(w, .05).pins[B.out]?.high).toBeTruthy()
  }, 60_000)

  test('a screen, a temperature sensor, a light stick and a servo', async () => {
    const w = await python(circuit({ u: board, o: 'oled', d: 'dht11', n: 'neopixel', s: 'servo' }, ['o:GND - u:GND.1', 'o:VCC - u:3V3', 'o:SDA - u:8', 'o:SCL - u:9', 'd:VCC - u:3V3', 'd:GND - u:GND.1', `d:DATA - u:${B.in}`, 'n:GND - u:GND.1', 'n:5V - u:VIN', `n:DIN - u:${B.out2}`, 's:GND - u:GND.1', 's:V+ - u:VIN', `s:SIG - u:${B.out}`]), `import time
from machine import Pin, I2C, PWM
from dht import DHT11
from neopixel import NeoPixel
from ssd1306 import SSD1306_I2C
screen = SSD1306_I2C(128, 64, I2C(0, scl=Pin(9), sda=Pin(8))); screen.text("Hi", 0, 0); screen.show()
arm = PWM(Pin(${B.out}), freq=50); arm.duty_ns(1_000_000)
n = NeoPixel(Pin(${B.out2}), 8); n[2] = (0, 90, 255); n.write()
d = DHT11(Pin(${B.in})); time.sleep(1); d.measure(); print(d.temperature(), d.humidity())
`)
    w.control('d', 'temp', 31); w.control('d', 'hum', 60); expect(until(w, '31', 3)).toContain('31 60'); const { parts } = go(w, .1)
    expect(String(parts.n.rgb)).toMatch(/^0{12}005aff0+$/); expect(Number(parts.s.angle)).toBeLessThan(60); expect(String(parts.o.dots)).toMatch(/[^\u0100]/)
  }, 60_000)

  test('the practice Wi-Fi takes any password, and pages come', async () => {
    const net: string[] = [], w = await python(circuit({ u: board }, []), `import network, time, requests
w = network.WLAN(network.STA_IF)
w.active(True)
w.connect("Banao-WiFi", "any password")
while not w.isconnected():
    time.sleep_ms(100)
for page in "https://example.com/a", "http://example.com/b":
    r = requests.get(page)
    print(r.status_code, r.text)
print("done")
`, { net: (_, t) => { net.push(t) } })
    let said = ''; for (let i = 0; i < 90 && !said.includes('done'); i++) { const n = net.length; said += go(w, .1).serial; if (net.length > n) w.page(200, enc.encode('hello')) }
    expect(said).toContain('200 hello\r\n200 hello\r\ndone')
  }, 60_000)

  test('a program that only looks at the clock and a pin does not keep the computer busy', async () => {
    const w = await python(circuit({ u: board, b: 'button' }, [`u:${B.in} - b:1a`, 'b:2a - u:GND.1']), `from machine import Pin\nimport time\nb = Pin(${B.in}, Pin.IN, Pin.PULL_UP); t = time.ticks_ms()\nwhile True:\n    if time.ticks_diff(time.ticks_ms(), t) >= 100:\n        t = time.ticks_add(t, 100); print(time.ticks_ms(), b.value())\n`)
    const from = performance.now(); run(w, 3); expect(performance.now() - from).toBeLessThan(6000)
    const rows = w.frame().serial.trim().split('\r\n').map(r => +r.split(' ')[0]); expect(rows.length).toBeGreaterThan(28); expect(rows.length).toBeLessThan(31); for (let i = 1; i < rows.length; i++) expect(Math.abs(rows[i] - rows[i - 1] - 100)).toBeLessThan(3)
  }, 60_000)
})
