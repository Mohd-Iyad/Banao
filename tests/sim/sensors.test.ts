import { describe, expect, it } from 'vitest'
import { after, circuit, createWorld, kinds, program, run } from './kit'

const sonar = (trig: string, echo: string) => circuit({ uno: 'uno', s: 'hcsr04' }, ['uno:5V - s:VCC', 'uno:GND.1 - s:GND', `uno:9 - s:${trig}`, `uno:10 - s:${echo}`])
const lines = (s: string) => s.trim().split('\n').slice(1, -1).map(Number)

describe('distance sensor', () => {
  it('is right within 1 cm from 2 to 400 cm', () => {
    for (const cm of [2, 5, 30, 100, 250, 400]) {
      const w = createWorld(sonar('TRIG', 'ECHO'), program('sonar'), { controls: { 's.cm': cm } }); run(w, 0.4); const f = w.frame(), n = lines(f.serial)
      expect(n.length).toBeGreaterThan(2); expect(f.faults).toEqual([]); for (const x of n) expect(Math.abs(x - cm)).toBeLessThan(1)
    }
  })
  it('times out when nothing is there', () => { const w = createWorld(sonar('TRIG', 'ECHO'), program('sonar'), { controls: { 's.cm': 0 } }); run(w, 0.5); expect(new Set(lines(w.frame().serial))).toEqual(new Set([0])) })
  it('gives nothing with trigger and echo swapped, and says so', () => {
    const w = createWorld(sonar('ECHO', 'TRIG'), program('sonar'), { controls: { 's.cm': 30 } }); run(w, 0.5); const f = w.frame()
    expect(new Set(lines(f.serial))).toEqual(new Set([0])); expect(kinds(f)).toContain('pins-swapped'); expect(kinds(f)).not.toContain('burned')
  })
  it('needs power', () => {
    const w = createWorld(circuit({ uno: 'uno', s: 'hcsr04' }, ['uno:3V3 - s:VCC', 'uno:GND.1 - s:GND', 'uno:9 - s:TRIG', 'uno:10 - s:ECHO']), program('sonar')), f = after(w, 0.5, 0.4)
    expect(new Set(lines(f.serial))).toEqual(new Set([0])); const x = f.faults.find(y => y.kind === 'unpowered')!; expect(x.explain).toContain('3.3 V'); expect(x.at.ref).toBe('s:VCC')
  })
})

describe('temperature sensor', () => {
  const dht = (data: string) => circuit({ uno: 'uno', d: 'dht11' }, ['uno:5V - d:VCC', 'uno:GND.1 - d:GND', `uno:${data} - d:DATA`])
  it('gives the temperature and humidity to the real library', () => {
    const w = createWorld(dht('7'), program('dht7'), { controls: { 'd.temp': 31, 'd.hum': 64 } }); run(w, 2.3); expect(w.frame().serial.trim()).toBe('31.00 64.00')
    w.control('d', 'temp', 8); w.control('d', 'hum', 20); run(w, 2.1); const f = w.frame(); expect(f.serial.trim()).toBe('8.00 20.00'); expect(f.faults).toEqual([])
  })
  it('gives nan when its data wire is on another pin', () => { const w = createWorld(dht('8'), program('dht7')); run(w, 2.4); expect(w.frame().serial.trim()).toBe('nan nan') })
})

describe('light and infrared sensors', () => {
  it('falls on AO in bright light, and DO follows the level', () => {
    const p = circuit({ uno: 'uno', l: 'ldr' }, ['uno:5V - l:VCC', 'uno:GND.1 - l:GND', 'l:AO - uno:A0', 'l:DO - uno:2'])
    const w = createWorld(p, program('read'), { controls: { 'l.light': 0.2, 'l.level': 0.5 } }); let f = after(w, 0.2)
    expect(Math.abs(lines(f.serial).at(-1)! - 819)).toBeLessThan(4); expect(f.parts.l.on).toBe(false); expect(f.pins['2'].high).toBe(true)
    w.control('l', 'light', 0.9); f = after(w, 0.2); expect(Math.abs(lines(f.serial).at(-1)! - 102)).toBeLessThan(4); expect(f.parts.l.on).toBe(true); expect(f.pins['2'].high).toBe(false); expect(f.faults).toEqual([])
  })
  it('pulls OUT low when something is near', () => {
    const w = createWorld(circuit({ uno: 'uno', i: 'ir' }, ['uno:5V - i:VCC', 'uno:GND.1 - i:GND', 'i:OUT - uno:2']), program('copy'))
    const far = after(w, 0.2); expect(far.pins['2'].high).toBe(true); expect(lines(far.serial).at(-1)).toBe(1); w.control('i', 'near', true); const f = after(w, 0.2); expect(f.pins['2'].high).toBe(false); expect(lines(f.serial).at(-1)).toBe(0); expect(f.parts.i.on).toBe(true); expect(f.faults).toEqual([])
  })
})
