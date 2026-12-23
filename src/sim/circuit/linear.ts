// The linear algebra. Nodes that only touch resistors and plain sources are eliminated once and kept;
// only the "active" nodes (parts that bend or change with time) are solved again on every iteration.
//
// Diagonals are never stored: every part's row adds up to zero except for what leaks to ground, so the
// diagonal is that leak minus the rest of the row. This keeps the tiny GMIN exact beside a near-perfect wire.

/** Leak from every node to ground, in siemens (1 teraohm). A node held by nothing else sits near 0 V. */
export const GMIN = 1e-12

export class Reduction {
  readonly nl: number
  readonly m: number
  /** Node number to position: passive nodes first, then active nodes, ground last */
  readonly pos: Int32Array
  private readonly n: number
  private readonly w: number
  private readonly a: Float64Array
  private readonly e: Float64Array
  private readonly d: Float64Array
  private readonly r: Float64Array
  // Non-zero entries of the eliminated part, for quick right-hand sides
  private readonly start: Int32Array
  private readonly idx: Int32Array
  private readonly low: Float64Array
  private readonly up: Float64Array

  constructor(nodes: number, passive: number[], active: number[]) {
    this.n = nodes
    this.w = nodes + 1
    this.nl = passive.length
    this.m = active.length
    this.pos = new Int32Array(nodes + 1)
    this.pos[0] = nodes
    passive.forEach((node, i) => { this.pos[node] = i })
    active.forEach((node, i) => { this.pos[node] = this.nl + i })
    this.a = new Float64Array(this.w * this.w)
    this.e = new Float64Array(this.w)
    this.d = new Float64Array(this.w)
    this.r = new Float64Array(this.w)
    this.start = new Int32Array(this.nl + 1)
    this.idx = new Int32Array(this.nl * nodes)
    this.low = new Float64Array(this.nl * nodes)
    this.up = new Float64Array(this.nl * nodes)
  }

  clear(): void { this.a.fill(0) }

  conductance(a: number, b: number, g: number): void {
    const i = this.pos[a], j = this.pos[b]
    this.a[i * this.w + j] -= g
    this.a[j * this.w + i] -= g
  }

  /** Eliminate the passive nodes. Writes what is left for the active nodes into s (m+1 wide) and leak. */
  reduce(s: Float64Array, leak: Float64Array): void {
    const { a, e, d, n, w, nl, m } = this
    for (let i = 0; i < n; i++) e[i] = GMIN - a[i * w + n]
    let p = 0
    for (let k = 0; k < nl; k++) {
      this.start[k] = p
      const kr = k * w
      let sum = e[k]
      for (let j = k + 1; j < n; j++) sum -= a[kr + j]
      d[k] = 1 / sum
      for (let i = k + 1; i < n; i++) {
        const aik = a[i * w + k], aki = a[kr + i]
        if (aik === 0 && aki === 0) continue
        const f = aik / sum
        this.idx[p] = i; this.low[p] = f; this.up[p] = aki; p++
        if (f === 0) continue
        const ir = i * w
        for (let j = k + 1; j < n; j++) a[ir + j] -= f * a[kr + j]
        e[i] -= f * e[k]
      }
    }
    this.start[nl] = p
    for (let i = 0; i < m; i++) {
      leak[i] = e[nl + i]
      for (let j = 0; j < m; j++) s[i * (m + 1) + j] = a[(nl + i) * w + nl + j]
      s[i * (m + 1) + m] = 0
    }
  }

  clearRhs(): void { this.r.fill(0) }
  inject(node: number, amps: number): void { this.r[this.pos[node]] += amps }

  /** Carry the injected currents over to the active nodes */
  forward(rhs: Float64Array): void {
    const { r, start, idx, low, nl, m } = this
    for (let k = 0; k < nl; k++) {
      const rk = r[k]
      if (rk !== 0) for (let p = start[k]; p < start[k + 1]; p++) r[idx[p]] -= low[p] * rk
    }
    for (let i = 0; i < m; i++) rhs[i] = r[nl + i]
  }

  /** All node volts from the active ones. v is by node number. */
  back(x: Float64Array, v: Float64Array): void {
    const { r, d, start, idx, up, nl, m, n, pos, e } = this
    for (let i = 0; i < m; i++) e[nl + i] = x[i]
    for (let k = nl - 1; k >= 0; k--) {
      let sum = r[k]
      for (let p = start[k]; p < start[k + 1]; p++) sum -= up[p] * e[idx[p]]
      e[k] = sum * d[k]
    }
    for (let node = 1; node <= n; node++) v[node] = e[pos[node]]
  }
}

/** Factoring and solving in the given order, looking only at places that can be other than zero. Same matrix layout as `factor`. */
export class Shape {
  private readonly m: number
  private readonly start: Int32Array
  private readonly cols: Int32Array

  /** `later[k]`: the nodes after k that k is linked to when its turn comes */
  constructor(later: number[][]) {
    this.m = later.length
    this.start = new Int32Array(this.m + 1)
    later.forEach((l, k) => { this.start[k + 1] = this.start[k] + l.length })
    this.cols = Int32Array.from(later.flatMap((l) => l.sort((a, b) => a - b)))
  }

  /** False if a pivot is too weak in this order. The matrix is spoiled then. */
  factor(s: Float64Array, leak: Float64Array, d: Float64Array): boolean {
    const { m, start, cols } = this, w = m + 1
    for (let i = 0; i < m; i++) d[i] = leak[i] - s[i * w + m]
    for (let k = 0; k < m; k++) {
      const kr = k * w, from = start[k], to = start[k + 1]
      let sum = d[k], big = 0
      for (let p = from; p < to; p++) {
        const x = s[kr + cols[p]]
        sum -= x
        if (x > big) big = x; else if (-x > big) big = -x
      }
      if (!(Math.abs(sum) > 1e-4 * big)) return false
      const ek = d[k], inv = 1 / sum
      for (let q = from; q < to; q++) {
        const i = cols[q], ir = i * w
        if (s[ir + k] === 0) continue
        const f = s[ir + k] *= inv
        for (let p = from; p < to; p++) { const j = cols[p]; s[ir + j] -= f * s[kr + j] }
        d[i] -= f * ek
      }
      d[k] = inv
    }
    return true
  }

  substitute(s: Float64Array, d: Float64Array, r: Float64Array, x: Float64Array): void {
    const { m, start, cols } = this, w = m + 1
    for (let k = 0; k < m; k++) x[k] = r[k]
    for (let k = 0; k < m; k++) {
      const rk = x[k]
      if (rk !== 0) for (let p = start[k]; p < start[k + 1]; p++) x[cols[p]] -= s[cols[p] * w + k] * rk
    }
    for (let k = m - 1; k >= 0; k--) {
      let sum = x[k]
      const kr = k * w
      for (let p = start[k]; p < start[k + 1]; p++) sum -= s[kr + cols[p]] * x[cols[p]]
      x[k] = sum * d[k]
    }
  }
}

/** Columns of the present pivot row that are not zero */
let cols = new Int32Array(64)
const room = (m: number): void => { if (cols.length < m) cols = new Int32Array(2 * m) }

/** Factor in place. Row m and column m are ground. `at` gives the order used. False if no pivot is strong enough to trust. */
export function factor(s: Float64Array, leak: Float64Array, d: Float64Array, at: Int32Array, m: number): boolean {
  const w = m + 1
  room(m)
  const col = cols
  for (let i = 0; i < m; i++) { d[i] = leak[i] - s[i * w + m]; at[i] = i }
  for (let k = 0; k < m; k++) {
    const kr = k * w
    // Take the next node, or the first later one whose own leak and links outweigh what controls it from elsewhere
    let sum = 0, n = 0, t = k
    for (; t < m; t++) {
      const tr = t * w
      let big = 0
      sum = d[t]; n = 0
      for (let j = k; j < m; j++) {
        const x = s[tr + j]
        if (x === 0 || j === t) continue
        col[n++] = j; sum -= x
        if (x > big) big = x; else if (-x > big) big = -x
      }
      if (Math.abs(sum) > 1e-4 * big) break
    }
    if (t === m) return false
    if (t !== k) {
      const tr = t * w
      for (let j = 0; j < m; j++) { const x = s[kr + j]; s[kr + j] = s[tr + j]; s[tr + j] = x }
      for (let i = 0; i < m; i++) { const x = s[i * w + k]; s[i * w + k] = s[i * w + t]; s[i * w + t] = x }
      const x = d[k]; d[k] = d[t]; d[t] = x
      const o = at[k]; at[k] = at[t]; at[t] = o
      for (let p = 0; p < n; p++) if (col[p] === k) col[p] = t
    }
    const ek = d[k], inv = 1 / sum
    for (let i = k + 1; i < m; i++) {
      const ir = i * w
      if (s[ir + k] === 0) continue
      const f = s[ir + k] *= inv
      for (let p = 0; p < n; p++) { const j = col[p]; s[ir + j] -= f * s[kr + j] }
      d[i] -= f * ek
    }
    d[k] = inv
  }
  return true
}

/** Solve with the factors. Overwrites r. */
export function substitute(s: Float64Array, d: Float64Array, at: Int32Array, r: Float64Array, x: Float64Array, m: number): void {
  const w = m + 1
  for (let k = 0; k < m; k++) x[k] = r[at[k]]
  for (let k = 0; k < m; k++) {
    const rk = x[k]
    if (rk !== 0) for (let i = k + 1; i < m; i++) x[i] -= s[i * w + k] * rk
  }
  for (let k = m - 1; k >= 0; k--) {
    let sum = x[k]
    const kr = k * w
    for (let j = k + 1; j < m; j++) sum -= s[kr + j] * r[j]
    r[k] = sum * d[k]
  }
  for (let k = 0; k < m; k++) x[at[k]] = r[k]
}

/** Slower but always finds a way: swaps rows. For amplifiers in odd feedback loops. */
export function pivoted(s: Float64Array, leak: Float64Array, r: Float64Array, x: Float64Array, m: number): boolean {
  const w = m + 1
  room(m)
  const col = cols
  for (let i = 0; i < m; i++) {
    let sum = leak[i] - s[i * w + m]
    for (let j = 0; j < m; j++) if (j !== i) sum -= s[i * w + j]
    s[i * w + i] = sum
  }
  for (let k = 0; k < m; k++) {
    let best = k
    for (let i = k + 1; i < m; i++) if (Math.abs(s[i * w + k]) > Math.abs(s[best * w + k])) best = i
    if (!(Math.abs(s[best * w + k]) > 0)) return false
    if (best !== k) {
      for (let j = k; j < m; j++) { const t = s[k * w + j]; s[k * w + j] = s[best * w + j]; s[best * w + j] = t }
      const t = r[k]; r[k] = r[best]; r[best] = t
    }
    const kr = k * w
    let n = 0
    for (let j = k + 1; j < m; j++) if (s[kr + j] !== 0) col[n++] = j
    for (let i = k + 1; i < m; i++) {
      const ir = i * w
      if (s[ir + k] === 0) continue
      const f = s[ir + k] / s[kr + k]
      for (let p = 0; p < n; p++) { const j = col[p]; s[ir + j] -= f * s[kr + j] }
      r[i] -= f * r[k]
    }
  }
  for (let k = m - 1; k >= 0; k--) {
    let sum = r[k]
    for (let j = k + 1; j < m; j++) sum -= s[k * w + j] * x[j]
    x[k] = sum / s[k * w + k]
  }
  return true
}
