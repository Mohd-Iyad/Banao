import { describe, expect, it } from 'vitest'
import { EXAMPLES } from '../../src/extras/examples'
import { emptyProject, type Project, type WireColor } from '../../src/model/types'
import { crc32, makeDocx, xml } from '../../src/save/docx'
import { makePdf, type Pen } from '../../src/save/pdf'
import { buildReport, clean, type Image, type Report } from '../../src/save/report'

const made = new Date(2026, 11, 23, 14, 5, 9), jpeg = Uint8Array.from([0xFF, 0xD8, 0xFF, 0xD9]), image: Image = { jpeg, width: 200, height: 100 }
/** Remembers what it was asked to draw */
const pen = () => { const asked: string[] = []; const p: Pen = { width: (s, t) => [...s].length * t.size * 0.6, draw: (s, t) => { asked.push(s); return { ...image, w: [...s].length * t.size * 0.6, h: 14, up: 10 } } }; return { p, asked } }
const report = (x: Partial<Report> = {}): Report => ({ title: 'My light', made, picture: null, parts: [], wires: [], code: [], ...x })
const latin = (b: Uint8Array) => Buffer.from(b).toString('latin1')
const pageCount = (s: string) => s.match(/\/Type \/Page /g)!.length
/** Every place in the list points at its object, and every stream is as long as it says */
function sound(b: Uint8Array) {
  const s = latin(b), list = +/startxref\n(\d+)\n%%EOF\n$/.exec(s)![1]; expect(s.slice(list, list + 5)).toBe('xref\n')
  const count = +/^xref\n0 (\d+)\n/.exec(s.slice(list))![1], rows = s.slice(list).split('\n').slice(2, 2 + count); expect(s).toContain(`/Size ${count} `)
  rows.forEach((r, n) => { expect(r.length).toBe(19); if (n) expect(s.slice(+r.slice(0, 10)).startsWith(`${n} 0 obj\n`)).toBe(true) })
  for (const m of s.matchAll(/\/Length (\d+)>>\nstream\n/g)) expect(s.slice(m.index + m[0].length + +m[1]).startsWith('\nendstream\n')).toBe(true)
  for (const m of s.matchAll(/(\d+) 0 R/g)) expect(+m[1]).toBeLessThan(count)
  return s
}
const code = (...lines: string[]) => [{ name: 'sketch.ino', lines }]
/** Opens a zip without any help */
function unzip(b: Uint8Array): Map<string, Buffer> {
  const f = Buffer.from(b), end = f.length - 22, out = new Map<string, Buffer>(); expect(f.readUInt32LE(end)).toBe(0x06054B50)
  let at = f.readUInt32LE(end + 16); expect(at + f.readUInt32LE(end + 12)).toBe(end)
  for (let i = 0; i < f.readUInt16LE(end + 10); i++) {
    expect(f.readUInt32LE(at)).toBe(0x02014B50); const crc = f.readUInt32LE(at + 16), size = f.readUInt32LE(at + 24), n = f.readUInt16LE(at + 28), from = f.readUInt32LE(at + 42), name = f.toString('utf8', at + 46, at + 46 + n)
    expect(f.readUInt32LE(from)).toBe(0x04034B50); expect(f.readUInt32LE(from + 14)).toBe(crc)
    const data = f.subarray(from + 30 + n, from + 30 + n + size); expect(crc32(data)).toBe(crc); out.set(name, data); at += 46 + n
  }
  return out
}
const word = (r: Report) => unzip(makeDocx(r)).get('word/document.xml')!.toString('utf8')
/** Every tag is closed in the right order, and nothing is left that XML does not allow */
function wellFormed(s: string) {
  const open: string[] = []; expect(s).not.toMatch(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/)
  for (const m of s.matchAll(/<(\/?)([\w:]+)((?:\s[\w:]+="[^"<]*")*)\s*(\/?)>|<\?[^>]*\?>|(<)|&(?!(?:amp|lt|gt|quot);)/g)) { if (m[0].startsWith('<?')) continue; if (!m[2]) throw new Error(`Bad XML at ${s.slice(m.index, m.index + 40)}`); if (m[1]) expect(open.pop()).toBe(m[2]); else if (!m[4]) open.push(m[2]) }
  expect(open).toEqual([])
}
const HOSTILE = '"><script>&amp;(\\)%%EOF\u0000\uD800 endobj'

describe('the report', () => {
  it('lists parts with values, wires in plain words, and the whole code', () => {
    const r = buildReport(EXAMPLES[0].project, made, null)
    expect(r.parts.some(p => /^Resistor, \d+ Ω$/.test(p.name))).toBe(true); expect(r.code[0].lines[0]).toBe('const int LED = 13;')
    const wires = r.wires.flatMap(g => g.list); expect(wires.length).toBe(EXAMPLES[0].project.wires.length); expect(wires.map(w => w.n)).toEqual(wires.map((_, i) => i + 1)); expect(wires.some(w => /on the board$/.test(w.from))).toBe(true)
  })
  it('an empty project, unknown parts and strange titles work', () => {
    const p = { ...emptyProject(HOSTILE), code: [] }, r = buildReport(p, made, null); expect([r.parts, r.wires, r.code]).toEqual([[], [], []]); expect(r.title).not.toMatch(/[\u0000\uD800]/)
    const odd: Project = { ...p, parts: [{ id: 'x', type: 'laser<&>', at: [0, 0] }] }; expect(buildReport(odd, made, null).parts[0].name).toBe('laser<&>')
    for (const x of [r, buildReport(odd, made, null)]) { sound(makePdf(x, pen().p)); wellFormed(word(x)) }
  })
  it('takes out control characters and halves of characters, nothing else', () => { expect(clean('a\u0000b\tc\uD83Dd 😀 ಕ')).toBe('ab\tcd 😀 ಕ') })
})

describe('PDF', () => {
  it('has a sound list of objects, with and without a picture, for every example', () => {
    expect(pageCount(sound(makePdf(report({ picture: image }), pen().p)))).toBe(1)
    for (const e of EXAMPLES) { const s = sound(makePdf(buildReport(e.project, made, image), pen().p)); expect(s).toContain('(Made with Banao) Tj'); expect(s).not.toContain('NaN') }
  })
  it('long code goes on over as many pages as it needs, every line once, with its number', () => {
    const s = sound(makePdf(report({ code: code(...Array.from({ length: 600 }, (_, i) => `line_${i + 1}();`)) }), pen().p)), n = pageCount(s)
    expect(n).toBeGreaterThan(8); expect(n).toBeLessThan(12); expect(s).toContain(`(Page ${n} of ${n}) Tj`)
    expect([...s.matchAll(/\(line_(\d+)\\\(\\\);\) Tj/g)].map(m => +m[1])).toEqual(Array.from({ length: 600 }, (_, i) => i + 1)); expect(s).toContain('(600) Tj')
    for (const m of s.matchAll(/1 0 0 1 ([\d.-]+) ([\d.-]+) Tm/g)) { expect(+m[2]).toBeGreaterThan(20); expect(+m[2]).toBeLessThan(842) }
  })
  it('a long line is cut into pieces that fit and nothing is lost', () => {
    const long = `  String s = "${'abc defgh '.repeat(60)}";`, solid = 'x'.repeat(1000), s = sound(makePdf(report({ code: code(long, solid) }), pen().p))
    const pieces = [...s.matchAll(/\/F3 9 Tf \(((?:[^\\)]|\\.)*)\) Tj/g)].map(m => m[1].replace(/\\(.)/g, '$1')); expect(pieces.join('')).toBe(long + solid)
    expect(Math.max(...pieces.map(p => p.length))).toBeLessThanOrEqual(87)
  })
  it('two hundred parts and a thousand wires work', () => {
    const parts = Array.from({ length: 200 }, (_, i) => ({ count: 1, name: `Part ${i}`, detail: 'Good to know '.repeat(8) })), list = Array.from({ length: 1000 }, (_, i) => ({ n: i + 1, from: `Pin ${i} on the board`, to: 'Hole a5 on the breadboard', color: 'red' as WireColor }))
    const s = sound(makePdf(report({ parts, wires: [{ title: 'The other wires', list }] }), pen().p)); for (const w of ['(Part 199) Tj', '(Pin 999 on the board) Tj']) expect(s).toContain(w)
    expect(s.match(/\(How many\) Tj/g)!.length).toBeGreaterThan(3) // the names of the columns come back on every page
  })
  it('escapes brackets and slashes, and keeps Western letters as text', () => {
    const { p, asked } = pen(), s = sound(makePdf(report({ title: 'A (b) \\ c', code: code('// é € “µ”') }), p)); expect(s).toContain('(A \\(b\\) \\\\ c) Tj'); expect(s).toContain('(// \\351 \\200 \\223\\265\\224) Tj'); expect(asked).toEqual([])
  })
  it('the ohm sign of a resistor is a real letter', () => { const { p, asked } = pen(); expect(sound(makePdf(report({ parts: [{ count: 1, name: 'Resistor, 220 Ω', detail: '' }] }), p))).toContain('(Resistor, 220 ) Tj /F4 10.5 Tf (W) Tj'); expect(asked).toEqual([]) })
  it('other letters are drawn, not turned into question marks', () => {
    const lines = ['// ಬೆಳಕು ಆನ್', '// रोशनी चालू', '// روشنی', 'x = 1; // 😀'], { p, asked } = pen(), s = sound(makePdf(report({ title: 'ನನ್ನ ದೀಪ', code: code(...lines, lines[0]) }), p))
    expect(asked).toEqual(['ನನ್ನ ದೀಪ', ...lines]); expect(s).not.toMatch(/\([^)]*\?[^)]*\) Tj/); expect(s.match(/ Do Q EMC/g)!.length).toBe(6) // the same line twice is one picture
  })
})

describe('Word', () => {
  it('is a sound zip with every file that its lists name', () => {
    const files = unzip(makeDocx(buildReport(EXAMPLES[0].project, made, image))); for (const [n, b] of files) if (/xml|rels/.test(n)) wellFormed(b.toString('utf8'))
    expect(files.get('word/media/circuit.jpg')).toEqual(Buffer.from(jpeg))
    for (const m of files.get('[Content_Types].xml')!.toString().matchAll(/PartName="\/([^"]+)"/g)) expect(files.has(m[1])).toBe(true)
    for (const m of files.get('word/_rels/document.xml.rels')!.toString().matchAll(/Target="([^"]+)"/g)) expect(files.has(`word/${m[1]}`)).toBe(true)
    expect(unzip(makeDocx(report())).has('word/media/circuit.jpg')).toBe(false)
  })
  it('the check number is the usual one', () => expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xCBF43926))
  it('hostile words stay words', () => {
    expect(xml('<a & "b">\u0001')).toBe('&lt;a &amp; &quot;b&quot;&gt;')
    const r = report({ title: HOSTILE, picture: image, parts: [{ count: 1, name: HOSTILE, detail: ']]>' }], wires: [{ title: HOSTILE, list: [{ n: 1, from: HOSTILE, to: HOSTILE, color: 'white' }] }], code: code(HOSTILE, '\tif (a < b && c > d)', '// ಬೆಳಕು 😀') })
    for (const [n, b] of unzip(makeDocx(r))) if (/xml|rels/.test(n)) wellFormed(b.toString('utf8'))
    const s = word(r); expect(s).not.toContain('<script'); expect(s).toContain('<w:tab/><w:t xml:space="preserve">if (a &lt; b &amp;&amp; c &gt; d)</w:t>'); expect(s).toContain('// ಬೆಳಕು 😀')
  })
  it('six hundred lines of code are six hundred lines', () => expect(word(report({ code: code(...Array.from({ length: 600 }, (_, i) => `${i};`)) })).match(/w:val="Code"/g)!.length).toBe(600))
})
