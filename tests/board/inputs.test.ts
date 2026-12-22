import { expect, test } from 'vitest'
import { MS, US, bench, type Bench } from './harness'

const lines = (b: Bench) => b.text.trim().split('\r\n')

test('analogRead asks for the right pin while the conversion samples', () => {
  const b = bench('analog')
  Object.assign(b.volts, { A0: 0, A1: 1, A2: 2.5, A3: 3.3, A4: 4.999, A5: 5 })
  b.run(4)
  const [first] = b.text.split('\n')
  expect(first).toBe('0 204 512 675 1023 1023 0')
  expect(b.reads.slice(0, 7).map(r => r.pin)).toEqual(['A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'A0'])
  // A conversion takes 13 ADC clocks of 128 cycles, plus the program's own work
  const gaps = b.reads.slice(1, 6).map((r, i) => r.cycle - b.reads[i].cycle)
  for (const gap of gaps.slice(1)) { expect(gap).toBeGreaterThanOrEqual(13 * 128); expect(gap).toBeLessThan(13 * 128 + 200) }
})

test('analogRead uses the 1.1 V reference when asked', () => {
  const b = bench('analog')
  b.volts.A0 = 0.55
  b.run(4)
  const values = b.text.split('\n')[0].split(' ').map(Number)
  expect([values[0], values[6]]).toEqual([112, 512])
})

test('analogRead sees the voltage of that moment', () => {
  const b = bench('analog')
  b.run(1)
  const at = b.reads.at(-1)!.cycle
  // Between two samples nothing is asked
  expect(b.reads.filter(r => r.cycle === at)).toHaveLength(1)
  expect(b.reads.every((r, i) => i === 0 || r.cycle > b.reads[i - 1].cycle)).toBe(true)
})

test('pulseIn measures a 1160 us echo', () => {
  const b = bench('pulse')
  b.onPin = (pin, drive, cycle) => {
    if (pin !== '9' || drive.high || !b.edges['9'].at(-2)?.high) return
    b.at(cycle + 450 * US, () => b.uno.setLevel('10', true))
    b.at(cycle + 1610 * US, () => b.uno.setLevel('10', false))
  }
  b.run(1000)
  const [trigger] = b.edges['9'].filter(e => e.high)
  const fall = b.edges['9'].find(e => e.cycle > trigger.cycle)!
  expect((fall.cycle - trigger.cycle) / US).toBeGreaterThan(10)
  expect((fall.cycle - trigger.cycle) / US).toBeLessThan(16)
  const measured = lines(b).map(Number).sort((x, y) => x - y)
  expect(measured.length).toBeGreaterThan(40)
  // pulseIn counts its own loops, so each millis() interrupt during the echo (every 1024 us) hides about 6 us.
  // Usually there is one, sometimes two.
  expect(Math.abs(measured[measured.length >> 1] - 1160)).toBeLessThan(8)
  expect(measured[0]).toBeGreaterThanOrEqual(1160 - 13)
  expect(measured.at(-1)).toBeLessThan(1160 + 8)
  expect(measured.filter(us => us < 1152).length / measured.length).toBeLessThan(0.25)
})

test('pulseIn gives 0 when nothing comes back', () => {
  const b = bench('pulse')
  b.run(60)
  expect(lines(b)[0]).toBe('0')
})

test('INPUT_PULLUP is reported, and the button is read', () => {
  const b = bench('pullup')
  b.uno.setLevel('2', true)
  b.run(1)
  expect(b.edges['2']).toMatchObject([{ mode: 'pullup', high: true }])
  expect(b.edges.A3).toMatchObject([{ mode: 'pullup', high: true }])
  expect(b.edges['13']).toMatchObject([{ mode: 'output', high: false }])
  b.uno.setLevel('2', false)
  b.run(1)
  b.uno.setLevel('2', true)
  b.run(1)
  expect(b.edges['13'].map(e => e.high)).toEqual([false, true, false])
  expect(Object.keys(b.edges).sort()).toEqual(['13', '2', 'A3'])
})

test('attachInterrupt on pin 2, falling edge, answers within a few microseconds', () => {
  const b = bench('interrupt')
  b.uno.setLevel('2', true)
  b.run(5)
  for (let i = 1; i <= 5; i++) {
    const at = b.uno.cycle
    b.uno.setLevel('2', false)
    b.run(1)
    expect(b.edges['13'].at(-1)!.high).toBe(i % 2 === 1)
    expect(b.edges['13'].at(-1)!.cycle - at).toBeLessThan(20 * US)
    b.uno.setLevel('2', true)
    b.run(1)
  }
  expect(lines(b)).toEqual(['1', '2', '3', '4', '5'])
})

test('a pin change interrupt sees every edge', () => {
  const b = bench('fastpins')
  b.run(1)
  for (let i = 0; i < 6; i++) { b.uno.setLevel('12', i % 2 === 0); b.run(0.01) }
  expect(b.edges['13'].slice(1)).toHaveLength(6)
})

/** What a DHT11 answers: 40 bits, each 50 us low and then 26 us (0) or 70 us (1) high */
function answerLikeDht11(b: Bench, pin: string, temperature: number, humidity: number) {
  const bytes = [humidity, 0, temperature, 0, (humidity + temperature) & 0xff]
  let lowSince = 0
  b.uno.setLevel(pin, true)
  b.onPin = (p, drive, cycle) => {
    if (p !== pin) return
    if (drive.mode === 'output') { if (!drive.high) lowSince = cycle; return }
    if (!lowSince || cycle - lowSince < 18 * MS) return
    lowSince = 0
    let t = cycle + 30 * US
    const hold = (high: boolean, us: number) => { b.at(t, () => b.uno.setLevel(pin, high)); t += us * US }
    hold(false, 80); hold(true, 80)
    for (const byte of bytes) for (let bit = 7; bit >= 0; bit--) { hold(false, 50); hold(true, (byte >> bit) & 1 ? 70 : 26) }
    hold(false, 50); hold(true, 0)
  }
}
test('the DHT library reads 25 C and 60 %', () => {
  const b = bench('dht')
  answerLikeDht11(b, '7', 25, 60)
  b.run(4500)
  expect(lines(b)).toEqual(['25.00 60.00', '25.00 60.00'])
})
test('the DHT library says nan when no sensor answers', () => {
  const b = bench('dht')
  b.uno.setLevel('7', true)
  b.run(2500)
  expect(lines(b)).toEqual(['nan nan'])
})
