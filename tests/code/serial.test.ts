import { describe, expect, it } from 'vitest'
import { axis, steadyAxis, lastNumber, readings, toLines, toSeries } from '../../src/code/serial'

describe('numbers in a printed line', () => {
  const values = (s: string) => readings(s).map(r => [r.name, r.value])
  it('reads plain numbers', () => {
    expect(values('512')).toEqual([['', 512]])
    expect(values(' -3.25 \r')).toEqual([['', -3.25]])
    expect(values('1, 2;3\t4')).toEqual([['Number 1', 1], ['Number 2', 2], ['Number 3', 3], ['Number 4', 4]])
  })
  it('reads labels', () => {
    expect(values('light:512')).toEqual([['light', 512]])
    expect(values('light:512,temp:23.5')).toEqual([['light', 512], ['temp', 23.5]])
    expect(values('Temperature: 23.5 C Humidity: 40 %')).toEqual([['Temperature', 23.5], ['Humidity', 40]])
    expect(values('A0 = 7')).toEqual([['A0', 7]])
    expect(values('Distance: 12cm')).toEqual([['Distance', 12]])
    expect(values('Value 512')).toEqual([['Value', 512]])
  })
  it('leaves words alone', () => {
    for (const s of ['', 'Full', 'Button 1 was pressed', 'nan', '-', '...', '12:30']) expect(readings(s)).toEqual([])
  })
  it('is quick with strange text', () => {
    const t = performance.now(); readings('a '.repeat(10000) + '1x'); readings('a '.repeat(99) + '1!'); readings('1 '.repeat(99) + 'x')
    expect(performance.now() - t).toBeLessThan(50)
  })
})

describe('last number', () => {
  it('waits for the end of the line', () => {
    expect(lastNumber('500\n51')).toBe(500)
    expect(lastNumber('500\r\n512\r\n')).toBe(512)
    expect(lastNumber('512\nNot full\n')).toBe(512)
  })
  it('works without any new lines', () => {
    expect(lastNumber('5 6 7')).toBe(6)
    expect(lastNumber('5')).toBeNull()
    expect(lastNumber('')).toBeNull()
  })
})

describe('lines', () => {
  it('drops the empty end and carriage returns', () => expect(toLines('a\r\nb\r\n')).toEqual(['a', 'b']))
  it('keeps empty lines in the middle and a half-printed line', () => expect(toLines('a\n\nb')).toEqual(['a', '', 'b']))
  it('keeps only the newest', () => expect(toLines('1\n2\n3\n4\n', 2)).toEqual(['3', '4']))
  it('drops the cut first line of a full text', () => {
    const text = '1234567\n'.repeat(3000).slice(-19999 - 1)
    expect(toLines(text, 9999).every(l => l === '1234567')).toBe(true)
    expect(toLines(text)).toHaveLength(2000)
  })
})

describe('graph', () => {
  it('makes one series for each name', () => {
    const { series, count } = toSeries('light:1 temp:20\nhello\nlight:2 temp:21\nlight:3\nlight:9')
    expect(count).toBe(3)
    expect(series).toEqual([{ name: 'light', points: [[0, 1], [1, 2], [2, 3]] }, { name: 'temp', points: [[0, 20], [1, 21]] }])
  })
  it('keeps the newest points', () => expect(toSeries('1\n2\n3\n', 2).series[0].points).toEqual([[0, 2], [1, 3]]))
  it('copes with empty lines and leaves out the cut first line of a full text', () => {
    expect(toSeries('\n\n5\n\n').series).toEqual([{ name: '', points: [[0, 5]] }])
    expect(toSeries('\n').count).toBe(0)
    const { series, count } = toSeries('123456789\n'.repeat(2001).slice(-20005), 9999)
    expect(count).toBeGreaterThan(1990); expect(series[0].points.every(p => p[1] === 123456789)).toBe(true)
  })
  it('has round axis values around the data', () => {
    expect(axis(0, 1023).ticks).toEqual([0, 250, 500, 750, 1000])
    expect(axis(20.1, 23.9).ticks).toEqual([21, 22, 23])
    for (const [a, b] of [[5, 5], [0, 0], [-3, 8], [-0.02, 0.013], [1e6, 1.2e6], [-9, -9]]) {
      const t = axis(a, b); expect(t.lo).toBeLessThanOrEqual(a); expect(t.hi).toBeGreaterThanOrEqual(b)
      expect(t.ticks.length).toBeGreaterThan(1); expect(t.ticks.length).toBeLessThan(6)
    }
  })
  it('keeps its range while the data still fits', () => {
    const wide = axis(0, 1000)
    expect(steadyAxis(wide, 100, 900)).toBe(wide)
    expect(steadyAxis(wide, 100, 1001)).not.toBe(wide)
    expect(steadyAxis(wide, 100, 120)).not.toBe(wide)
  })
})
