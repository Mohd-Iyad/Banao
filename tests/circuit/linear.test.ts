import { expect, it } from 'vitest'
import { factor, Shape, substitute } from '../../src/sim/circuit/linear'

it('looking only at the places that can be filled gives the same answer as looking at all of them', () => {
  let seed = 7; const random = () => (seed = Math.imul(seed, 1103515245) + 12345 & 0x7fffffff) / 0x7fffffff
  for (let round = 0; round < 60; round++) {
    const m = 3 + Math.floor(random() * 12), w = m + 1, s = new Float64Array(w * w), leak = Float64Array.from({ length: w }, () => 1e-3 * (1 + random())), rhs = Float64Array.from({ length: w }, () => random() - .5)
    const near = Array.from({ length: m }, () => new Set<number>())
    for (let i = 1; i < m; i++) for (let j = 0; j < i; j++) if (j === i - 1 || random() < .15) { const g = 10 ** (random() * 6 - 5); s[i * w + j] = s[j * w + i] = -g; near[i].add(j); near[j].add(i) }
    // A node that is taken out joins its neighbours
    const later = near.map((_, k) => { const l = [...near[k]].filter(n => n > k); for (const a of l) for (const b of l) if (a !== b) near[a].add(b); return l })
    const a = s.slice(), da = new Float64Array(w), xa = new Float64Array(w), at = new Int32Array(w), b = s.slice(), db = new Float64Array(w), xb = new Float64Array(w), shape = new Shape(later)
    expect(factor(a, leak, da, at, m)).toBe(true); substitute(a, da, at, rhs.slice(), xa, m)
    expect(shape.factor(b, leak, db)).toBe(true); shape.substitute(b, db, rhs.slice(), xb)
    for (let i = 0; i < m; i++) expect(Math.abs(xa[i] - xb[i])).toBeLessThan(1e-9 * (1 + Math.abs(xa[i])))
  }
})
