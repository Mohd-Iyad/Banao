import { expect, test } from 'vitest'
import { neat, show, trust } from '../../src/instruments/format'

test('three digits and a short unit', () => {
  expect(show(2.2512, 'V')).toBe('2.25 V'); expect(show(5, 'V')).toBe('5.00 V'); expect(show(0.0456, 'V')).toBe('45.6 mV'); expect(show(-0.5, 'V')).toBe('-500 mV')
  expect(show(0.0132, 'A')).toBe('13.2 mA'); expect(show(0.0000412, 'A')).toBe('41.2 µA'); expect(show(1.5, 'A')).toBe('1.50 A')
  expect(show(220, 'Ω')).toBe('220 Ω'); expect(show(4700, 'Ω')).toBe('4.70 kΩ'); expect(show(1e6, 'Ω')).toBe('1.00 MΩ')
  expect(show(490.2, 'Hz')).toBe('490 Hz'); expect(show(0.00204, 's')).toBe('2.04 ms')
})
test('rounding up moves to the next unit, never "1000 mV"', () => {
  expect(show(0.9999, 'V')).toBe('1.00 V'); expect(show(999.9, 'Ω')).toBe('1.00 kΩ'); expect(show(0.0009999, 'A')).toBe('1.00 mA')
})
test('noise is zero, and a number that is not a number is never shown', () => {
  expect(show(1e-9, 'V')).toBe('0 V'); expect(show(-3e-9, 'A')).toBe('0 A'); expect(show(NaN, 'V')).toBe('-'); expect(show(Infinity, 'Ω')).toBe('-')
})
test('chosen values have no extra zeros', () => { expect(neat(220, 'Ω')).toBe('220 Ω'); expect(neat(0.002, 's')).toBe('2 ms'); expect(neat(4700, 'Ω')).toBe('4.7 kΩ'); expect(neat(1e-7, 'F')).toBe('100 nF') })
test('fewer digits when the reading is rough', () => { expect(trust(0.002)).toBe(3); expect(trust(0.02)).toBe(2); expect(show(487.3, 'Hz', trust(0.02))).toBe('490 Hz'); expect(trust(0.2)).toBe(1) })
