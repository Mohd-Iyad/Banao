import { expect, it } from 'vitest'
import { runningLine } from '../../src/code/runningLine'

it('at full speed shows a line only when it stays', () => {
  const r = runningLine()
  expect(r.frame(0, 5, [], 'full').line).toBeNull()
  expect(r.frame(60, 5, [], 'full').line).toBeNull()
  expect(r.frame(120, 5, [5, 5], 'full').line).toBe(5)
  expect(r.frame(150, 6, [6], 'full').line).toBe(5)
  expect(r.frame(260, 6, [], 'full').line).toBe(6)
})
it('at full speed never flickers in a quick loop', () => {
  const r = runningLine(), seen = new Set<unknown>()
  for (let t = 0; t < 3000; t += 33) seen.add(r.frame(t, 9 + (t % 2), [8, 9, 10], 'full').line)
  expect([...seen]).toEqual([null])
})
it('lets go of a line that is over', () => {
  const r = runningLine(); r.frame(0, 5, [], 'full'); r.frame(110, 5, [], 'full')
  for (let t = 140; t < 400; t += 33) r.frame(t, 5, [4, 5, 6], 'full')
  expect(r.frame(400, 5, [4, 6], 'full').line).toBeNull()
})
it('in slow motion leaves a trail, newest first, and changes at most ten times a second', () => {
  const r = runningLine()
  expect(r.frame(0, 3, [1, 2], 'slow')).toEqual({ line: 3, trail: [2, 1] })
  expect(r.frame(33, 4, [], 'slow').line).toBe(3)
  expect(r.frame(110, 5, [], 'slow')).toEqual({ line: 5, trail: [4, 3, 2] })
})
it('one line at a time answers at once', () => {
  const r = runningLine(); r.frame(0, 3, [], 'each')
  expect(r.frame(1, 4, [], 'each')).toEqual({ line: 4, trail: [3] })
  expect(r.clear().line).toBeNull()
})
