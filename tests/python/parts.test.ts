// Python with the parts and with the Wi-Fi: the libraries that Banao brings, those inside MicroPython, and the examples
import { expect, test } from 'vitest'
import { PYTHON_EXAMPLES } from '../../src/extras/examples-python'
import { circuit, run } from '../sim/kit'
import { python } from './py'

const WIFI = 'import network, time\nw = network.WLAN(network.STA_IF)\nw.active(True)\nw.connect("Banao-WiFi", "any password")\nwhile not w.isconnected():\n    time.sleep_ms(100)\n'
const enc = new TextEncoder(), I2C = 'from machine import Pin, I2C\ni = I2C(0, scl=Pin(22), sda=Pin(21))\n'
type W = Awaited<ReturnType<typeof python>>
const go = (w: W, seconds: number) => { run(w, seconds); const f = w.frame(); expect(f.faults).toEqual([]); return f }
/** Runs until the program said this, or for so many seconds */
const until = (w: W, words: string, seconds: number) => { let said = ''; for (let t = 0; t < seconds && !said.includes(words); t += .1) said += go(w, .1).serial; return said }

test('an OLED screen and a text screen', async () => {
  const oled = await python(circuit({ u: 'esp32', s: 'oled' }, ['u:21 - s:SDA', 'u:22 - s:SCL', 'u:3V3 - s:VCC', 'u:GND.1 - s:GND']), `${I2C}from ssd1306 import SSD1306_I2C\nd = SSD1306_I2C(128, 64, i)\nd.text("Hi", 0, 0)\nd.show()\nprint("ok")\n`)
  expect(until(oled, 'ok', 2)).toContain('ok'); const { broken: _, ...screen } = go(oled, .1).parts.s; expect(JSON.stringify(screen).length).toBeGreaterThan(100)
  const lcd = await python(circuit({ u: 'esp32', s: 'lcd1602' }, ['u:21 - s:SDA', 'u:22 - s:SCL', 'u:VIN - s:VCC', 'u:GND.1 - s:GND']), `${I2C}from i2c_lcd import I2cLcd\nd = I2cLcd(i, 0x27, 2, 16)\nd.putstr("Hello\\nBanao")\nprint("ok")\n`)
  expect(until(lcd, 'ok', 2)).toContain('ok'); expect(go(lcd, .1).parts.s.text).toBe('Hello'.padEnd(16) + 'Banao'.padEnd(16))
}, 60_000)

test.each([['dht11', 'DHT11', '31 60'], ['dht22', 'DHT22', '-5.5 60.0']])('the %s, on a wire that both sides pull down', async (type, name, want) => {
  const w = await python(circuit({ u: 'esp32', d: type }, ['d:GND - u:GND.1', 'd:VCC - u:3V3', 'd:DATA - u:4']), `import time\nfrom machine import Pin\nfrom dht import ${name}\nd = ${name}(Pin(4))\nwhile True:\n    time.sleep(2)\n    d.measure()\n    print(d.temperature(), d.humidity())\n`)
  w.control('d', 'temp', type === 'dht11' ? 31 : -5.5); w.control('d', 'hum', 60); expect(go(w, 4.6).serial).toBe(`${want}\r\n`.repeat(2))
}, 60_000)

test('distance, pixels, a servo, a timer and an interrupt', async () => {
  const far = await python(circuit({ u: 'esp32', s: 'hcsr04', a: ['resistor', { ohms: 1000 }], c: ['resistor', { ohms: 2000 }] }, ['s:VCC - u:VIN', 's:GND - u:GND.1', 's:TRIG - u:5', 's:ECHO - a:1', 'a:2 - u:18', 'a:2 - c:1', 'c:2 - u:GND.1']), 'from hcsr04 import HCSR04\nprint(HCSR04(5, 18).distance_cm())\n', { controls: { 's.cm': 80 } })
  const cm = parseFloat(go(far, .3).serial); expect(cm).toBeGreaterThan(78); expect(cm).toBeLessThan(82)
  const pixels = await python(circuit({ u: 'esp32', s: 'neopixel' }, ['s:DIN - u:4', 's:GND - u:GND.1', 's:5V - u:VIN']), 'from machine import Pin\nfrom neopixel import NeoPixel\nn = NeoPixel(Pin(4), 8)\nn[0] = (255, 0, 0)\nn[1] = (0, 255, 0)\nn.write()\n')
  expect(String(go(pixels, .3).parts.s.rgb)).toMatch(/^ff0000,?00ff00,?000000/i)
  const servo = await python(circuit({ u: 'esp32', s: 'servo' }, ['s:SIG - u:4', 's:GND - u:GND.1', 's:V+ - u:VIN']), 'from machine import Pin, PWM\np = PWM(Pin(4), freq=50)\np.duty_ns(1_000_000)\n')
  const turn = go(servo, 1.5).parts.s; expect(Number(turn.angle)).toBeLessThan(60)
  const both = await python(circuit({ u: 'esp32', b: 'button' }, ['u:18 - b:1a', 'b:2a - u:GND.1']), 'from machine import Pin, Timer\nPin(18, Pin.IN, Pin.PULL_UP).irq(lambda p: print("press"), Pin.IRQ_FALLING)\nTimer(0).init(period=200, callback=lambda t: print("tick"))\n')
  expect(go(both, 1.1).serial.match(/tick/g)?.length).toBe(5); both.control('b', 'down', true); expect(go(both, .1).serial).toContain('press')
}, 90_000)

test('pages from the internet, also safe ones', async () => {
  const net: string[] = [], w = await python(circuit({ u: 'esp32' }, []), `${WIFI}import requests\nfor page in "https://example.com/a", "http://example.com/b":\n    r = requests.get(page)\n    print(r.status_code, r.text)\nprint("done")\n`, { net: (_, t) => { net.push(t) } })
  let said = ''; for (let i = 0; i < 90 && !said.includes('done'); i++) { const n = net.length; said += go(w, .1).serial; if (net.length > n) w.page(200, enc.encode('hello')) }
  expect(said).toContain('200 hello\r\n200 hello\r\ndone'); expect(net.map(x => x.split('\n')[1])).toEqual(['https://example.com/a', 'http://example.com/b'])
}, 60_000)

const example = (id: string) => PYTHON_EXAMPLES.find(e => e.id === id)!.project
test.each(PYTHON_EXAMPLES.map(e => [e.id]))('example %s works and harms nothing', async id => {
  const p = example(id), w = await python(p, p.code[0].text); expect(until(w, 'Traceback', 3)).not.toContain('Traceback'); expect(w.frame().faults).toEqual([])
}, 60_000)
test('example python-blink goes on and off', async () => {
  const p = example('python-blink'), w = await python(p, p.code[0].text), lit: boolean[] = []; for (let i = 0; i < 40; i++) lit.push(Number(go(w, .1).parts.led1.bright) > .05)
  expect(lit.filter((x, i) => x && !lit[i - 1]).length).toBe(4)
}, 60_000)
test('example python-weather shows the air', async () => {
  const p = example('python-weather'), w = await python(p, p.code[0].text); w.control('dht1', 'temp', 31); w.control('dht1', 'hum', 60); expect(go(w, 4.5).parts.lcd1.text).toBe('Heat: 31 C'.padEnd(16) + 'Damp: 60 %'.padEnd(16))
}, 60_000)
test('example python-web lets a visitor turn the light on and off', async () => {
  const net: string[] = [], p = example('python-web'), w = await python(p, p.code[0].text, { net: (_, t) => { net.push(t) } }), lit = () => { go(w, .5); return Number(go(w, .1).parts.led1.bright) > .05 }
  expect(until(w, 'http://192.168.1.50', 6)).toContain('Open my page: http://192.168.1.50'); expect(lit()).toBe(false)
  w.visit('7\nGET\n/on\n'); expect(lit()).toBe(true); expect(net[0]).toMatch(/^7\n200\ntext\/html\n[^]*<h1>My LED<\/h1>/); w.visit('8\nGET\n/off\n'); expect(lit()).toBe(false)
}, 60_000)
