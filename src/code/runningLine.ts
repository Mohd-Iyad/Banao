/** Decides which code lines to tint while running, so that full speed never flickers */
export interface Lit { line: number | null; /** lines just before it, newest first */ trail: number[] }
const NONE: Lit = { line: null, trail: [] }
const STAY = 100, HOLD = 150, STEP = 100, TRAIL = 3

export function runningLine() {
  let lit = NONE, next: number | null = null, since = 0, seen = 0, drawn = -Infinity, past: number[] = []
  return {
    /** Call for every frame. `each` = one line at a time, `slow` = slow motion, `full` = real speed */
    frame(now: number, line: number | null, trail: number[], pace: 'full' | 'slow' | 'each'): Lit {
      if (pace === 'full') {
        past = []
        if (line !== next || trail.some(l => l !== line)) { next = line; since = now }
        if (lit.trail.length) lit = NONE
        if (line !== null && now - since > STAY) { seen = now; if (lit.line !== line) lit = { line, trail: [] } }
        else if (lit.line !== null && now - seen > HOLD) lit = NONE
        return lit
      }
      for (const l of line === null ? trail : [...trail, line]) if (past.at(-1) !== l) past.push(l)
      past = past.slice(-40)
      if (!past.length || (pace === 'slow' && now - drawn < STEP)) return lit
      const [first, ...rest] = [...new Set([...past].reverse())], before = rest.slice(0, TRAIL)
      if (first === lit.line && before.join() === lit.trail.join()) return lit
      drawn = now
      return lit = { line: first, trail: before }
    },
    clear() { lit = NONE; next = null; past = []; drawn = -Infinity; return lit },
  }
}
