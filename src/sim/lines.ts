// Which line of the student's code is running, from the chip's program address
import type { LineMap } from '../compiler/types'

/** Enough for the biggest chip: 128 KB of program */
const WORDS = 65536
export class Lines {
  /** The line shown: while library code runs, this stays at the student's line that called it */
  now: number | null = null
  private at = new Uint16Array(WORDS); private starts = new Uint8Array(WORDS); private from = -1
  private passed: number[] = []
  constructor(map: LineMap) {
    map.forEach(([address, line], i) => { this.at.fill(line, address >> 1, i + 1 < map.length ? map[i + 1][0] >> 1 : WORDS); if (line) this.starts[address >> 1] = 1 })
  }
  /** The chip is about to run this address. Returns true if a new line of code begins here. */
  see(pc: number): boolean {
    const w = pc >> 1, line = this.at[w]; if (!line) return false
    const starts = this.starts[w] === 1, fresh = starts && (line !== this.now || w === this.from)
    if (line !== this.now) { this.now = line; this.passed.push(line); if (this.passed.length > 200) this.passed.splice(0, 100) }
    if (starts) this.from = w
    return fresh
  }
  /** The student's line at this address, or 0 for library code */
  readonly lineAt = (address: number) => this.at[address >> 1]
  /** This line is running, seen from outside */
  put(line: number) { if (line && line !== this.now) { this.now = line; this.passed.push(line); if (this.passed.length > 200) this.passed.splice(0, 100) } }
  trail(): number[] { const t = this.passed.slice(-40); this.passed = []; return t }
}
