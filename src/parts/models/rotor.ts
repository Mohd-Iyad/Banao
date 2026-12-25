// The turning part of a stepper motor: a magnet that follows two coils, four steps for each round
/** Looks this often if the motor does what the code asks */
const CHECK_US = 500_000
export function rotor(us: () => number, alive: () => boolean, fastest: number) {
  let at = 0.5, goal = 0.5, since = 0, pulled: number | null = null, asked = 0, from = 0.5, pushes = 0, checked = 0, bad: 'order' | 'speed' | null = null
  const near = (d: number) => ((d + 2) % 4 + 4) % 4 - 2
  const move = () => { const most = fastest * (us() - since) / 1e6, d = goal - at; since = us(); if (alive()) at += Math.max(-most, Math.min(most, d)) }
  return {
    get at() { return at }, get bad() { return bad }, move,
    /** How strongly the two coils pull, from -1 to 1. `more`: how many steps this counts as. Left out, it is counted from how far the pull has turned. */
    pull(a: number, b: number, more?: number) {
      move(); if (!a && !b) { pushes += more ?? 0; goal = at; return }
      const to = Math.atan2(b, a) * 2 / Math.PI, far = pulled === null ? 0 : near(to - pulled)
      asked += far; pushes += more ?? Math.abs(far); pulled = to
      // Straight across, both ways are equally far, so nothing happens
      const d = near(to - at); goal = Math.abs(d) > 1.95 ? at : at + d
    },
    check() {
      if (us() - checked <= CHECK_US) return
      move(); const lost = Math.abs(asked - (at - from)); bad = pushes < 20 || lost < 6 ? null : pushes > fastest * CHECK_US / 1e6 * 0.95 ? 'speed' : 'order'
      asked = pushes = 0; from = at; checked = us()
    },
  }
}
