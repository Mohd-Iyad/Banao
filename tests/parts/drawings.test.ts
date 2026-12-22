import { expect, test } from 'vitest'
import { PARTS } from '../../src/parts'
import type { PartDef } from '../../src/parts/def'
import type { PropValue } from '../../src/model/types'
import { bandsOf, ohmsText } from '../../src/parts/resistor-code'

/** Every drawing a part can make: each choice of each prop, and several lengths for stretch parts */
function drawings(d: PartDef): string[] {
  const base: Record<string, PropValue> = Object.fromEntries(d.props.map(p => [p.id, p.default]))
  const sets = [base, {}, ...d.props.flatMap(p => (p.kind === 'choice' ? p.choices.map(c => c.value) : p.choices ?? []).map(v => ({ ...base, [p.id]: v })))]
  return sets.flatMap(s => (d.mount === 'stretch' ? [undefined, 1, 2, 3.2, 5, 14] : [undefined]).map(span => d.draw(s, span)))
}

/** Small strict XML check: balanced tags, quoted and unrepeated attributes, no stray < or & */
function parseXml(s: string): string[] {
  const open: string[] = [], seen: string[] = []; let at = 0
  while (at < s.length) {
    if (s[at] !== '<') { const end = s.indexOf('<', at), t = s.slice(at, end < 0 ? s.length : end); if (/&(?!(amp|lt|gt|quot|apos|#\d+);)|>/.test(t)) throw Error('bad text ' + t); at += t.length; continue }
    const m = /^<(\/?)([a-zA-Z]+)((?:\s+[\w:-]+="[^"<&]*")*)\s*(\/?)>/.exec(s.slice(at)); if (!m) throw Error('bad tag at ' + s.slice(at, at + 60))
    if (m[1]) { if (open.pop() !== m[2]) throw Error('unbalanced ' + m[2]) }
    else { seen.push(m[2]); if (!m[4]) open.push(m[2]); const names = [...m[3].matchAll(/([\w:-]+)=/g)].map(x => x[1]); if (new Set(names).size !== names.length) throw Error('repeated attribute ' + m[0]) }
    at += m[0].length
  }
  if (open.length) throw Error('not closed: ' + open); return seen
}

test.each(Object.values(PARTS).map(d => [d.type, d] as const))('%s draws clean SVG', (_t, d) => {
  for (const s of drawings(d)) {
    expect(s).not.toMatch(/NaN|undefined|Infinity|null/)
    for (const tag of parseXml(s)) expect(['g', 'path', 'rect', 'circle', 'text']).toContain(tag)
    expect(s).not.toMatch(/href|https?:|javascript:|\son\w+=|style=/i)
    for (const u of s.matchAll(/url\(([^)]*)\)/g)) expect(u[1]).toMatch(/^#bp-/)
    expect(s).not.toMatch(/arduino/i)
  }
})

test('resistor stripes', () => {
  expect(bandsOf(220)).toEqual(['red', 'red', 'brown', 'gold'])
  expect(bandsOf(1000)).toEqual(['brown', 'black', 'red', 'gold'])
  expect(bandsOf(4700)).toEqual(['yellow', 'violet', 'red', 'gold'])
  expect(bandsOf(10_000)).toEqual(['brown', 'black', 'orange', 'gold'])
  expect(bandsOf(1_000_000)).toEqual(['brown', 'black', 'green', 'gold'])
  expect(bandsOf(4.7)).toEqual(['yellow', 'violet', 'gold', 'gold'])
  expect(bandsOf(99.9)).toEqual(['brown', 'black', 'brown', 'gold'])
  expect([220, 4700, 10_000, 1_000_000].map(ohmsText)).toEqual(['220 Ω', '4.7 kΩ', '10 kΩ', '1 MΩ'])
})

test('every part and pin is explained in short plain words', () => {
  for (const d of Object.values(PARTS)) {
    expect(d.help.split(/[.!?](?:\s|$)/).filter(Boolean).length, d.type).toBeLessThanOrEqual(3)
    expect(d.help.length, d.type).toBeLessThanOrEqual(150)
    expect(d.words.length, d.type).toBeGreaterThan(2)
    for (const p of d.pins) { expect(p.name.length, p.id).toBeGreaterThan(0); expect(p.help, `${d.type} ${p.id}`).toMatch(/^[A-Z0-9].*\.$/) }
  }
  for (const [type, word] of [['led', 'light'], ['led', 'lamp'], ['potentiometer', 'knob']]) expect(PARTS[type].words).toContain(word)
})
