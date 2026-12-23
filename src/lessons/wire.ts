/** Left, right, middle height and bottom of a card, inside the grid */
export interface Card { l: number; r: number; y: number; b: number }
const OUT = 18, R = 12

/** The wire between each pair of cards, with a plug at both ends */
export const wirePaths = (cards: Card[]) => cards.slice(1).map((b, i) => {
  const a = cards[i], low = a.b + 20, plugs = `M${a.r - 1} ${a.y}h9M${b.l + 1} ${b.y}h-9`
  if (b.l > a.l) return { d: `M${a.r} ${a.y}H${b.l}`, plugs }
  const x = a.r + OUT, u = b.l - OUT
  return { plugs, d: `M${a.r} ${a.y}H${x - R}Q${x} ${a.y} ${x} ${a.y + R}V${low - R}Q${x} ${low} ${x - R} ${low}H${u + R}Q${u} ${low} ${u} ${low + R}V${b.y - R}Q${u} ${b.y} ${u + R} ${b.y}H${b.l}` }
})
