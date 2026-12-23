import { expect, test } from 'vitest'
import { findRoom, hits, type Spot } from '../../src/editor/room'

const view = { w: 700, h: 560 }, dot = (x: number, y: number): Spot => ({ x, y, w: 0, h: 0 })
test('a label sits above its hole when nothing is there', () => {
  expect(findRoom(dot(300, 300), 290, 70, 'above', 12, [], view)).toEqual({ x: 155, y: 218, w: 290, h: 70 })
})
test('the bar of a chosen breadboard is not covered: the label goes below the hole', () => {
  const bar = { x: 46, y: 238, w: 434, h: 46 }, at = findRoom(dot(284, 337), 290, 70, 'above', 12, [bar], view)
  expect(hits(at, bar)).toBe(false); expect(at.y).toBe(349)
})
test('it never covers a card or its own hole while there is room, wherever they are', () => {
  let seed = 7; const roll = (n: number) => { seed = seed * 16807 % 2147483647; return seed % n }
  for (let n = 0; n < 3000; n++) {
    const about = dot(20 + roll(660), 20 + roll(520)), cards = Array.from({ length: 1 + roll(3) }, () => { const w = 80 + roll(220), h = 34 + roll(60); return { x: 8 + roll(view.w - w - 16), y: 8 + roll(view.h - h - 16), w, h } })
    const at = findRoom(about, 200 + roll(90), 34 + roll(40), roll(2) ? 'above' : 'below', 12, cards, view)
    expect(cards.filter(c => hits(at, c, 0)), JSON.stringify({ about, cards, at })).toEqual([]); expect(hits(at, about, 0)).toBe(false)
    expect(at.x >= 8 && at.y >= 8 && at.x + at.w <= view.w - 8 && at.y + at.h <= view.h - 8).toBe(true)
  }
})
