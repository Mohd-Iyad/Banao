import { describe, expect, it } from 'vitest'
import { emptyProject, LIMITS, type Part, type Project, type Wire, type WireColor } from '../../src/model/types'
import { bringUp, fromFile, toFile } from '../../src/save/file'
import { DEFS } from './defs'

const read = (text: string) => fromFile(text, DEFS)
const good = (): Project => ({
  format: 'banao', formatVersion: 1, meta: { title: 'Blink', author: 'Asha', notes: '' },
  parts: [
    { id: 'uno', type: 'uno', at: [0, 0], rot: 0 }, { id: 'bb1', type: 'breadboard', at: [32, 0], rot: 0 },
    { id: 'r1', type: 'resistor', leads: { 1: 'bb1:c5', 2: 'bb1:c10' }, props: { ohms: 220 } },
    { id: 'led1', type: 'led', leads: { A: 'bb1:d10', K: 'bb1:d11' }, props: { color: 'red' } },
  ],
  wires: [{ id: 'w1', from: 'uno:13', to: 'bb1:a5', color: 'yellow', bends: [[28, -2]] }, { id: 'w2', from: 'uno:GND.1', to: 'bb1:a11', color: 'black', bends: [] }],
  code: [{ name: 'sketch.ino', text: 'void setup() {}\nvoid loop() {}\n' }],
  view: { mode: '2d', center: [30, 8], zoom: 1 },
})

describe('writing a file', () => {
  it('looks like the example in the design', () => {
    const lines = toFile(good()).split('\n')
    expect(lines).toContain('  "meta": { "title": "Blink", "author": "Asha", "notes": "" },')
    expect(lines).toContain('    { "id": "uno", "type": "uno", "at": [0, 0], "rot": 0 },')
    expect(lines).toContain('    { "id": "r1", "type": "resistor", "leads": { "1": "bb1:c5", "2": "bb1:c10" }, "props": { "ohms": 220 } },')
    expect(lines).toContain('    { "id": "w1", "from": "uno:13", "to": "bb1:a5", "color": "yellow", "bends": [[28, -2]] },')
  })
  it('does not depend on the order things were set in', () => {
    const p = good(), r = p.parts[2]
    const q = { ...p, parts: [...p.parts.slice(0, 2), { props: r.props, leads: { 2: 'bb1:c10', 1: 'bb1:c5' }, type: r.type, id: r.id }, p.parts[3]] }
    expect(toFile(q)).toBe(toFile(p))
  })
})

// Small repeatable random numbers
const random = (seed: number) => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
const COLORS: WireColor[] = ['black', 'red', 'orange', 'yellow', 'green', 'blue', 'violet', 'white']
function randomProject(seed: number): Project {
  const r = random(seed), int = (n: number) => Math.floor(r() * n), pick = <T,>(a: readonly T[]) => a[int(a.length)]
  const num = () => { const n = Math.round((r() - 0.5) * 20000) / 100; return n === 0 ? 0 : n }
  const words = () => Array.from({ length: int(12) }, () => pick(['a', 'Ω', 'µ', '"', '\\', '\n', '\t', 'বা', '🙂', '</script>', ' ', '{', '٣', 'é'])).join('')
  const free = DEFS.breadboard.pins.map(p => `bb:${p.id}`), hole = () => free.splice(int(free.length), 1)[0]
  const parts: Part[] = [{ id: 'bb', type: 'breadboard', at: [num(), num()] }, { id: 'u', type: 'uno', at: [num(), num()], rot: pick([0, 90, 180, 270] as const) }]
  for (let i = 0, n = int(60); i < n; i++) {
    const type = pick(['led', 'resistor']), pins = DEFS[type].pins.map(p => p.id), plugged = r() < 0.6
    parts.push({ id: `p-${i}`, type, ...(plugged ? { leads: Object.fromEntries(pins.map(p => [p, hole()])) } : { at: [num(), num()] }), ...(r() < 0.5 && { rot: pick([0, 90, 180, 270] as const) }),
      ...(r() < 0.7 && { props: type === 'led' ? { color: pick(['red', 'green']) } : { ohms: 1 + int(1e6) } }) } as Part)
  }
  if (r() < 0.3) parts.push({ id: 'odd', type: 'laser', at: [1, 2], props: { mw: 5 }, beam: { on: true, path: [[1, 2], [3, 4]] } } as Part)
  const refs = parts.flatMap(p => (DEFS[p.type]?.pins ?? []).map(q => `${p.id}:${q.id}`))
  const wires: Wire[] = Array.from({ length: int(80) }, (_, i) => ({ id: `w${i}`, from: pick(refs), to: pick(refs), color: pick(COLORS), bends: Array.from({ length: int(4) }, () => [num(), num()] as [number, number]) })).filter(w => w.from !== w.to)
  return { format: 'banao', formatVersion: 1, meta: { title: 't' + words().replace(/[\n\t]/g, '').trim(), author: '', notes: words(), ...(r() < 0.3 && { goal: words() }) }, parts, wires,
    code: Array.from({ length: 1 + int(4) }, (_, i) => ({ name: `f${i}.ino`, text: words() })), view: { mode: pick(['2d', '3d']), center: [num(), num()], zoom: 0.25 + r() * 4 } }
}
it('gives back an identical project, 500 random ones', () => {
  for (let i = 0; i < 500; i++) {
    const p = randomProject(i), back = read(toFile(p))
    if (!back.ok) throw new Error(`${i}: ${back.why}`)
    expect(back.project).toEqual(p); expect(back.notes).toEqual([]); expect(toFile(back.project)).toBe(toFile(p))
  }
})

type Raw = any
const change = (f: (p: Raw) => void) => { const p = good() as Raw; f(p); return JSON.stringify(p) }
const nested = (n: number) => '['.repeat(n) + ']'.repeat(n)
const many = (n: number, f: (i: number) => unknown) => Array.from({ length: n }, (_, i) => f(i))

const refused: [string, string, RegExp][] = [
  ['nothing', '', /empty/], ['only spaces', '  \n', /empty/], ['not JSON', 'void setup() {}', /not a Banao project/], ['cut in half', toFile(good()).slice(0, 300), /damaged|cut short/],
  ['a picture', '\x89PNG\r\n\x1a\n\0\0', /not a Banao project/], ['a number', '5', /not a Banao project/], ['null', 'null', /not a Banao project/], ['a list', '[]', /not a Banao project/],
  ['other JSON', '{"name":"x"}', /not a Banao project/], ['too big', JSON.stringify({ ...good(), x: 'a'.repeat(LIMITS.bytes) }), /too big.*2 MB/],
  ['too big in letters of 3 bytes', change(p => { p.code[0].text = 'ব'.repeat(700_000) }), /too big/],
  ['very deep', `{"format":"banao","formatVersion":1,"parts":${nested(200_000)}}`, /inside each other/], ['deep unknown part', change(p => { p.parts.push({ id: 'q', type: 'laser', x: JSON.parse(nested(30)) }) }), /inside each other/],
  ['no version', change(p => { delete p.formatVersion }), /version/], ['version as text', change(p => { p.formatVersion = '1' }), /version/], ['version 0', change(p => { p.formatVersion = 0 }), /version/], ['version 1.5', change(p => { p.formatVersion = 1.5 }), /version/],
  ['no parts', change(p => { delete p.parts }), /list of parts/], ['parts is an object', change(p => { p.parts = { length: 5 } }), /list of parts/],
  ['201 parts', change(p => { p.parts = many(201, i => ({ id: `x${i}`, type: 'led', at: [0, 0] })) }), /201 parts.*200/],
  ['1001 wires', change(p => { p.wires = many(1001, i => ({ id: `x${i}`, from: 'uno:13', to: 'bb1:a1', color: 'red', bends: [] })) }), /1,001 wires.*1,000/],
  ['21 code files', change(p => { p.code = many(21, i => ({ name: `${i}.ino`, text: '' })) }), /21 code files.*20/],
  ['a part that is text', change(p => { p.parts[2] = 'r1' }), /Part 3 /], ['a part that is null', change(p => { p.parts[2] = null }), /Part 3 /],
  ['no type', change(p => { delete p.parts[2].type }), /^Part 3 \(r1\) has no type\.$/], ['no id', change(p => { delete p.parts[2].id }), /^Part 3 .*no id/],
  ['id with a script', change(p => { p.parts[2].id = '<img src=x onerror=alert(1)>' }), /Part 3 .*letters/], ['id with a colon', change(p => { p.parts[2].id = 'a:b' }), /Part 3 .*letters/], ['id too long', change(p => { p.parts[2].id = 'a'.repeat(41) }), /Part 3 .*40/],
  ['type with a path', change(p => { p.parts[2].type = '../../x' }), /Part 3 \(r1\).*type/], ['type from inside JavaScript', change(p => { p.parts[2].type = 'constructor' }), /Part 3 .*constructor/], ['id from inside JavaScript', change(p => { p.parts[2].id = 'toString' }), /Part 3 .*toString/],
  ['same id twice', change(p => { p.parts[3].id = 'r1' }), /Part 4.*r1.*already/], ['wire with a part id', change(p => { p.wires[0].id = 'r1' }), /Wire 1.*r1.*already/],
  ['a __proto__ key', toFile(good()).replace('"notes": ""', '"notes": "", "__proto__": { "x": 1 }'), /__proto__/], ['a constructor key', change(p => { p.parts[2].props = JSON.parse('{"constructor": {"prototype": {"x": 1}}}') }), /constructor/],
  ['position too large to be a number', change(() => {}).replace('"at":[32,0]', '"at":[1e999,0]'), /Part 2 \(bb1\).*position/], ['position far away', change(p => { p.parts[1].at = [1e7, 0] }), /Part 2 .*position/],
  ['position with one number', change(p => { p.parts[1].at = [1] }), /Part 2 .*position/], ['position as text', change(p => { p.parts[1].at = ['1', '2'] }), /Part 2 .*position/],
  ['turned by 45', change(p => { p.parts[1].rot = 45 }), /Part 2 .*turned/], ['turned by text', change(p => { p.parts[1].rot = '90' }), /Part 2 .*turned/],
  ['value as text', change(p => { p.parts[2].props.ohms = '220' }), /Part 3 .*Resistance.*number/], ['value as a list', change(p => { p.parts[2].props.ohms = [220] }), /Part 3 .*ohms/], ['props as a list', change(p => { p.parts[2].props = [1] }), /Part 3 /],
  ['leads as text', change(p => { p.parts[2].leads = 'bb1:a1' }), /Part 3 /], ['two legs in one hole', change(p => { p.parts[3].leads.A = 'bb1:c10' }), /Two legs.*c10.*r1.*led1/], ['both legs of a part in one hole', change(p => { p.parts[2].leads[2] = 'bb1:c5' }), /Two legs.*c5/],
  ['a wire that is a number', change(p => { p.wires[1] = 7 }), /Wire 2 /], ['a wire without an end', change(p => { delete p.wires[1].to }), /Wire 2 \(w2\)/], ['bends as text', change(p => { p.wires[0].bends = 'x' }), /Wire 1 .*bend/], ['a million bends', change(p => { p.wires[0].bends = many(5000, () => [0, 0]) }), /Wire 1 .*bend/],
  ['a bend that is not a number', change(p => { p.wires[0].bends = [[null, 2]] }), /Wire 1 .*bend/],
  ['code as text', change(p => { p.code = 'x' }), /code/], ['a code file without text', change(p => { p.code = [{ name: 'a.ino' }] }), /Code file 1/], ['two code files with one name', change(p => { p.code = [{ name: 'a.ino', text: '' }, { name: 'a.ino', text: '' }] }), /Code file 2/],
  ['title as an object', change(p => { p.meta.title = {} }), /title/],
]
describe('files that are refused', () => {
  it('has enough of them', () => expect(refused.length).toBeGreaterThanOrEqual(40))
  it.each(refused)('%s', (_, text, why) => {
    const r = read(text); expect(r.ok).toBe(false)
    if (!r.ok) { expect(r.why).toMatch(why); expect(r.why.length).toBeLessThan(220); expect(r.why).toMatch(/[.!]$/); expect(r.why).not.toMatch(/undefined|\[object|SyntaxError|<img/) }
  })
})

const opened = (text: string) => { const r = read(text); if (!r.ok) throw new Error(r.why); return r }
describe('files that are cleaned', () => {
  it.each<[string, (p: Raw) => void, RegExp, (p: Project) => void]>([
    ['a wire to a part that is not there', p => { p.wires[0].to = 'bb9:a5' }, /wire.*w1.*left out/i, p => expect(p.wires.map(w => w.id)).toEqual(['w2'])],
    ['a wire to a pin that is not there', p => { p.wires[0].from = 'uno:99' }, /wire.*w1/i, p => expect(p.wires).toHaveLength(1)],
    ['a wire from a pin to itself', p => { p.wires[0].to = 'uno:13' }, /wire.*w1/i, p => expect(p.wires).toHaveLength(1)],
    ['a leg in a hole that is not there', p => { p.parts[2].leads[1] = 'bb1:z99' }, /r1/, p => { expect(p.parts[2].leads).toEqual({ 2: 'bb1:c10' }) }],
    ['all legs nowhere', p => { p.parts[2].leads = { 1: 'no:1', 2: 'no:2' } }, /r1/, p => { expect(p.parts[2].leads).toBeUndefined(); expect(p.parts[2].at).toHaveLength(2) }],
    ['a leg in another part’s leg', p => { p.parts[2].leads[1] = 'led1:A' }, /r1/, p => { expect(p.parts[2].leads).toEqual({ 2: 'bb1:c10' }) }],
    ['a leg the part does not have', p => { p.parts[2].leads[7] = 'bb1:j1' }, /r1/, p => { expect(p.parts[2].leads).toEqual({ 1: 'bb1:c5', 2: 'bb1:c10' }) }],
    ['a board plugged into itself', p => { p.parts[1].leads = { a1: 'bb1:a2' } }, /bb1/, p => expect(p.parts[1].leads).toBeUndefined()],
    ['an unknown wire colour', p => { p.wires[0].color = 'url(https://x.example)' }, /colour/, p => expect(p.wires[0].color).toBe('black')],
    ['a colour that is not a choice', p => { p.parts[3].props.color = '"><script>alert(1)</script>' }, /led1/, p => expect(p.parts[3].props).toEqual({ color: 'red' })],
    ['a setting with markup', p => { p.parts[3].props.label = '<img src=x onerror=alert(1)>' }, /led1/, p => expect(p.parts[3].props).toEqual({ color: 'red' })],
    ['a value out of range', p => { p.parts[2].props.ohms = -5 }, /r1/, p => expect(p.parts[2].props).toEqual({ ohms: 1 })],
    ['control characters in code', p => { p.code[0].text = 'a\0b\x1b[31m\u202Ec\r\nd' }, /hidden/, p => expect(p.code[0].text).toBe('ab[31mc\nd')],
    ['control characters in the title', p => { p.meta.title = 'Bl\nin\0k' }, /hidden/, p => expect(p.meta.title).toBe('Blink')],
    ['half an emoji', p => { p.meta.notes = 'x\uD83D' }, /hidden/, p => expect(p.meta.notes).toBe('x')],
    ['a very long title', p => { p.meta.title = 'x'.repeat(5000) }, /title/, p => expect(p.meta.title).toHaveLength(120)],
    ['a code file name with a path', p => { p.code[0].name = '../../evil.exe' }, /name/, p => expect(p.code[0].name).not.toMatch(/[/\\]|^\./)],
    ['a view that makes no sense', p => { p.view = { mode: '4d', center: ['a'], zoom: -1 } }, /view/, p => expect(p.view).toEqual({ mode: '2d', center: [15, 25], zoom: 1 })],
  ])('%s', (_, f, note, check) => { const r = opened(change(f)); expect(r.notes.join('\n')).toMatch(note); expect(r.notes.join('\n')).not.toMatch(/<img|<script/); check(r.project); expect(opened(toFile(r.project)).notes).toEqual([]) })

  it('leaves out fields it does not know, without a fuss', () => {
    const r = opened(change(p => { p.extra = 1; p.meta.script = 'x'; p.wires[0].onclick = 'x'; p.parts[2].href = 'https://x.example' }))
    expect(r.project).toEqual(good())
  })
  it('fills in what a hand-written file may leave out', () => {
    const r = opened('{"format":"banao","formatVersion":1,"parts":[{"id":"uno","type":"uno"},{"id":"b","type":"breadboard","at":[30,0]}],"wires":[{"id":"w","from":"uno:13","to":"b:a1"}]}')
    expect(r.project.wires[0]).toEqual({ id: 'w', from: 'uno:13', to: 'b:a1', color: 'black', bends: [] })
    expect(r.project.code).toEqual(emptyProject().code); expect(r.project.meta.title).toBe('Untitled project'); expect(r.project.parts[0].at).toEqual([0, 0])
  })
  it('accepts a byte order mark', () => expect(opened('\uFEFF' + toFile(good())).project).toEqual(good()))
})

describe('unknown parts and newer files', () => {
  const laser = { id: 'l1', type: 'laser', at: [5, 5], props: { mw: 5 }, beam: { on: true, path: [[1, 2]] } }
  it('keeps unknown parts whole, with their wires', () => {
    const r = opened(change(p => { p.parts.push(laser); p.wires.push({ id: 'w3', from: 'l1:IN', to: 'uno:12', color: 'red', bends: [] }) }))
    expect(r.unknownParts).toEqual(['laser']); expect(r.project.parts[4]).toEqual(laser); expect(r.project.wires).toHaveLength(3)
    expect(opened(toFile(r.project)).project).toEqual(r.project)
  })
  it('takes markup out of unknown parts', () => {
    const r = opened(change(p => { p.parts.push({ ...laser, props: { a: '<b>', b: 'ok' } }) })); expect(r.project.parts[4].props).toEqual({ b: 'ok' })
  })
  it('opens a newer file where it can', () => { const r = opened(change(p => { p.formatVersion = 2; p.camera = {} })); expect(r.newer).toBe(true); expect(r.project).toEqual(good()) })
  it('says so when a newer file cannot be opened', () => { const r = read(change(p => { p.formatVersion = 9; p.parts = {} })); expect(r).toMatchObject({ ok: false, why: expect.stringMatching(/newer Banao/) }) })
  it('is ready to bring old files up to date, one version at a time', () => {
    const table = { 1: (f: Raw) => ({ ...f, a: 1 }), 2: (f: Raw) => ({ ...f, b: f.a + 1 }) }
    expect(bringUp({ formatVersion: 1 }, 3, table)).toEqual({ formatVersion: 3, a: 1, b: 2 })
  })
})

it('never throws, whatever is broken: 3,000 random changes', () => {
  const text = toFile(good()), r = random(7), bad = ['null', '{}', '[]', '-1', '1e999', '"x"', 'true', '""', '\\u0000', '__proto__', '"', '}', '𝟘']
  for (let i = 0; i < 3000; i++) { const at = Math.floor(r() * text.length), cut = Math.floor(r() * 12); const got = read(text.slice(0, at) + bad[Math.floor(r() * bad.length)] + text.slice(at + cut)); if (got.ok) expect(read(toFile(got.project)).ok).toBe(true); else expect(got.why).toMatch(/[.!]$/) }
})
