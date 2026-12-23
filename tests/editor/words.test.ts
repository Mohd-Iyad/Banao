import { describe, expect, it } from 'vitest'
import { findPin, openPin, partName, pinName, placeName, readValue, showValue, suggest, wireName } from '../../src/editor/words'
import { bb, DEFS as D, led, make, res, uno, wire } from './fakes'

const p = make([uno, bb, led, res, { id: 'bat', type: 'battery', at: [50, 0] }], [wire('w1', 'uno:13', 'bb1:a5')])
const two = make([uno, bb, { ...bb, id: 'bb2', at: [40, 30] }, led, { ...led, id: 'led2', leads: { A: 'bb2:d1', K: 'bb2:d2' } }])
describe('typed pins', () => {
  it.each([['uno 13', 'uno:13'], ['13', 'uno:13'], ['Pin 13', 'uno:13'], ['UNO:13', 'uno:13'], ['a10', 'bb1:a10'], ['A10', 'bb1:a10'], ['breadboard a10', 'bb1:a10'], ['a0', 'uno:A0'], ['A0', 'uno:A0'], ['a1', 'bb1:a1'], ['gnd', 'uno:GND.1'], ['uno gnd.2', 'uno:GND.2'], ['5V', 'uno:5V'], ['3.3 v', 'uno:3V3'], ['led long leg', 'led1:A'], ['led1 K', 'led1:K'], ['battery +', 'bat:+'], ['resistor 2', 'r1:2'], ['board 12', 'uno:12'], ['bp3', 'bb1:bp3']])('%s', (text, ref) => expect(findPin(p, D, text)).toEqual({ ok: true, ref }))
  it('explains what is wrong', () => {
    expect(findPin(p, D, '')).toEqual({ ok: false, why: 'Type a pin, like "uno 13" or "a10"' })
    expect(findPin(p, D, 'a40')).toEqual({ ok: false, why: 'There is no hole a40. The numbers go from 1 to 30' })
    expect(findPin(make([uno]), D, 'a10')).toEqual({ ok: false, why: 'There is no breadboard yet' })
    expect(findPin(p, D, 'banana')).toMatchObject({ ok: false, why: expect.stringContaining('"banana"') })
    expect(findPin(p, D, 'led z')).toMatchObject({ why: 'The LED has no such pin. It has A and K' })
    expect(findPin(two, D, 'a10')).toMatchObject({ why: 'There is more than one "a10". Add the part\'s name, like "breadboard 1 a10"' })
  })
  it('tells parts of the same kind apart', () => { expect(findPin(two, D, 'breadboard 2 a10')).toEqual({ ok: true, ref: 'bb2:a10' }); expect(findPin(two, D, 'led 2 long leg')).toEqual({ ok: true, ref: 'led2:A' }) })
  it('gives the free hole beside a plugged-in leg', () => expect(openPin(p, D, 'led1:A')).toEqual({ ok: true, ref: 'bb1:a10' }))
  it('suggests free pins, best first', () => {
    expect(suggest(p, D, 'uno 1').map(x => x.label)).toEqual(['uno 12', 'uno 11', 'uno 10'])
    expect(suggest(p, D, 'a').slice(0, 3).map(x => x.label)).toEqual(['led A', 'uno AREF', 'uno A0']); expect(suggest(p, D, 'a1')[0].label).toBe('a1')
    expect(suggest(p, D, 'zzz')).toEqual([])
  })
})
describe('names', () => {
  it('names parts and pins', () => {
    expect(partName(two, D, 'led2')).toBe('LED 2'); expect(pinName(p, D, 'led1:A')).toBe('LED, long leg (+)'); expect(pinName(two, D, 'bb2:a3')).toBe('a3 on Breadboard 2')
    expect(placeName(p, D, 'r1')).toBe('in c5 and c10'); expect(wireName(p, D, p.wires[0])).toBe('Green wire from 13 to a5')
  })
  it('writes and reads values', () => {
    expect([[220, 'Ω'], [4700, 'ohm'], [1e6, 'Ω'], [1e-5, 'F'], [9, 'V'], [100, 'µF']].map(([v, u]) => showValue(v as number, u as string))).toEqual(['220 Ω', '4.7 kΩ', '1 MΩ', '10 µF', '9 V', '100 µF'])
    expect(['4.7k', '220 ohm', '1M', '330', '10 kΩ', 'abc', '0'].map(t => readValue(t, 'Ω'))).toEqual([4700, 220, 1e6, 330, 10000, null, 0])
    expect(['10uF', '100 nF', '47'].map(t => readValue(t, 'µF'))).toEqual([10, 0.1, 47]); expect(readValue('10uF', 'F')).toBe(1e-5)
  })
})
