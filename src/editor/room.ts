// Finds a free place for a floating card. No page in here, so it can be tested with plain numbers.
export interface Spot { x: number; y: number; w: number; h: number }
/** Cards keep at least this much air between them */
const AIR = 6, EDGE = 8
export const hits = (a: Spot, b: Spot, air = 4) => a.x < b.x + b.w + air && b.x < a.x + a.w + air && a.y < b.y + b.h + air && b.y < a.y + a.h + air
const covered = (a: Spot, b: Spot) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))

/**
 * The place for a card of `w` by `h` that is nearest to what it is about and covers no other card, and not the thing itself.
 * It tries the wanted side, the other side, right and left, and beside each card that is in the way. If the view is full, it covers as little as possible.
 */
export function findRoom(about: Spot, w: number, h: number, side: 'above' | 'below', gap: number, taken: Spot[], view: { w: number; h: number }): Spot {
  const inX = (x: number) => Math.max(EDGE, Math.min(view.w - w - EDGE, x)), inY = (y: number) => Math.max(EDGE, Math.min(view.h - h - EDGE, y))
  const midX = about.x + about.w / 2, midY = about.y + about.h / 2, up = about.y - gap - h, down = about.y + about.h + gap
  const xs = [midX - w / 2, about.x + about.w + gap, about.x - gap - w, ...taken.flatMap(t => [t.x - AIR - w, t.x + t.w + AIR])].map(inX)
  const ys = [side === 'above' ? up : down, side === 'above' ? down : up, midY - h / 2, ...taken.flatMap(t => [t.y - AIR - h, t.y + t.h + AIR])].map(inY)
  let best: Spot = { x: xs[0], y: ys[0], w, h }, least = Infinity
  for (const y of ys) for (const x of xs) {
    const at = { x, y, w, h }, away = Math.hypot(Math.max(x - midX, 0, midX - x - w), Math.max(y - midY, 0, midY - y - h)), wrongSide = side === 'above' ? y + h > midY : y < midY
    const cost = away + Math.abs(x + w / 2 - midX) / 4 + (wrongSide ? 16 : 0) + (hits(at, about, 2) ? 5000 : 0) + taken.reduce((sum, t) => hits(at, t) ? sum + 2000 + covered(at, t) : sum, 0)
    if (cost < least) { least = cost; best = at }
  }
  return best
}
