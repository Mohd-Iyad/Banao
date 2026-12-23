// Writes a PDF by hand: A4 pages with the fonts every PDF program has. Those fonts only know Western letters,
// so a line with other letters (Kannada, Hindi, Urdu, emoji) is drawn by the pen and goes in as a picture.
import { type Image, longDate, type Report, SAYS, WIRE } from './report'

export interface Style { size: number; bold?: boolean; mono?: boolean }
/** A drawn line. All sizes in points; `up` is how far it reaches above the line the letters stand on. */
export interface Drawn extends Image { w: number; h: number; up: number }
export interface Pen { width(text: string, style: Style): number; draw(text: string, style: Style): Drawn }

// How wide each letter of Helvetica is, in thousandths of its size, from code 32 to 255
const WIDE = [
  '278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584 0 556 278 222 556 333 1000 556 556 333 1000 667 333 1000 278 611 278 278 222 222 333 333 350 556 1000 333 1000 500 333 944 278 500 667 278 333 556 556 556 556 260 556 333 737 370 556 584 333 737 333 400 584 333 333 333 556 537 278 333 333 365 556 834 834 834 611 667 667 667 667 667 667 1000 722 667 667 667 667 278 278 278 278 722 722 778 778 778 778 778 584 778 722 722 722 722 667 667 611 556 556 556 556 556 556 889 500 556 556 556 556 278 278 278 278 556 556 556 556 556 556 556 584 611 556 556 556 556 500 556 500',
  '278 333 474 556 556 889 722 238 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 333 333 584 584 584 611 975 722 722 722 722 667 611 778 722 278 556 722 611 833 722 778 667 778 722 667 611 722 667 944 667 667 611 333 278 333 584 556 333 556 611 556 611 556 333 611 611 278 278 556 278 889 611 611 611 611 389 556 333 611 556 778 556 556 500 389 280 389 584 0 556 278 278 556 500 1000 556 556 333 1000 667 333 1000 278 611 278 278 278 278 500 500 350 556 1000 333 1000 556 333 944 278 500 667 278 333 556 556 556 556 280 556 333 737 370 556 584 333 737 333 400 584 333 333 333 611 556 278 333 333 365 556 834 834 834 611 722 722 722 722 722 722 1000 722 667 667 667 667 278 278 278 278 722 722 778 778 778 778 778 584 778 722 722 722 722 667 667 611 556 556 556 556 556 556 889 556 556 556 556 556 278 278 278 278 611 611 611 611 611 611 611 584 611 611 611 611 611 556 611 556',
].map(s => s.split(' ').map(Number))
/** WinAnsi: like Latin-1, with these from 128 on */
const EXTRA = '€ ‚ƒ„…†‡ˆ‰Š‹Œ Ž  ‘’“”•–—˜™š›œ žŸ'
const code = (c: string): number => { const n = c.codePointAt(0)!; if ((n > 31 && n < 127) || (n > 159 && n < 256)) return n; const i = n > 255 ? EXTRA.indexOf(c) : -1; return i < 0 ? 0 : 128 + i }
/** The ohm sign is in nearly every parts list. The Symbol font has it, 768 wide. */
const OHM = /[Ω\u2126]/
const known = (s: string, st: Style) => [...s].every(c => code(c) || (!st.mono && OHM.test(c)))
const tidy = (s: string) => s.replace(/\u03BC/g, 'µ').normalize('NFC')

const n2 = (n: number) => String(Math.round(n * 100) / 100)
const literal = (s: string) => `(${[...s].map(c => { const n = code(c); return n > 126 ? `\\${n.toString(8)}` : c === '(' || c === ')' || c === '\\' ? `\\${c}` : c }).join('')})`
/** Any text at all, for the title of the file */
const wideText = (s: string) => `<FEFF${Array.from({ length: s.length }, (_, i) => s.charCodeAt(i).toString(16).padStart(4, '0')).join('')}>`
const rgb = (hex: string) => [0, 2, 4].map(i => n2(parseInt(hex.slice(i, i + 2), 16) / 255)).join(' ')

const W = 595.28, H = 841.89, SIDE = 48, TOP = 50, FOOT = 60, ROOM = W - 2 * SIDE
const BODY: Style = { size: 10.5 }, SMALL: Style = { size: 9 }, CODE: Style = { size: 9, mono: true }, GUTTER = 32

export function makePdf(r: Report, pen: Pen): Uint8Array<ArrayBuffer> {
  const pages: string[][] = []; let into: string[] = []
  const images: Image[] = [], drawn = new Map<string, { at: number; d: Drawn }>(); let y = 0
  const put = (s: string) => { into.push(s) }, page = () => { pages.push(into = []); y = TOP }, room = () => H - FOOT - y
  /** Starts a new page if this many points do not fit. True if it did. */
  const need = (h: number) => { if (h <= room() || y === TOP) return false; page(); return true }
  const width = (s: string, st: Style): number => !known(s, st) ? pen.width(s, st) : st.mono ? [...s].length * st.size * 0.6 : [...s].reduce((sum, c) => sum + (code(c) ? WIDE[st.bold ? 1 : 0][code(c) - 32] : 768), 0) * st.size / 1000

  /** Cuts a text into lines that fit. After a space where there is one, else anywhere, but never inside a letter with its marks. */
  function wrap(text: string, st: Style, wide: number): string[] {
    const s = tidy(text); if (s.length < 400 && width(s, st) <= wide) return [s]
    const bits = known(s, st) ? [...s] : typeof Intl !== 'undefined' && 'Segmenter' in Intl ? Array.from(new Intl.Segmenter().segment(s), x => x.segment) : [...s], out: string[] = []
    for (let i = 0; i < bits.length;) {
      let lo = 1, hi = Math.min(400, bits.length - i)
      while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (width(bits.slice(i, i + mid).join(''), st) <= wide) lo = mid; else hi = mid - 1 }
      if (i + lo < bits.length) { const space = bits.lastIndexOf(' ', i + lo - (bits[i + lo] === ' ' ? 0 : 1)); if (space > i + lo * 0.4) lo = Math.max(1, space - i + (st.mono ? 1 : 0)) }
      out.push(bits.slice(i, i + lo).join('')); i += lo
      if (!st.mono) while (bits[i] === ' ') i++
    }
    return out
  }
  function picture(s: string, st: Style) {
    const key = `${st.size} ${st.bold} ${st.mono} ${s}`; let got = drawn.get(key)
    if (!got) { const d = pen.draw(s, st); drawn.set(key, got = { at: images.push(d) - 1, d }) }
    return got
  }
  const heights = (s: string, st: Style) => { const d = known(s, st) ? null : picture(s, st).d; return { up: Math.max(st.size * 0.95, d?.up ?? 0), down: Math.max(st.size * 0.35, d ? d.h - d.up : 0) } }
  const high = (lines: string[], st: Style) => lines.reduce((h, s) => { const { up, down } = heights(s, st); return h + up + down }, 0)
  /** One line of text, its letters standing on `base` */
  function write(s: string, st: Style, x: number, base: number, ink = '0.08 0.1 0.17') {
    if (!s.trim()) return
    if (!known(s, st)) {
      const { at, d } = picture(s, st)
      return put(`/Span <</ActualText ${wideText(s)}>> BDC q ${n2(d.w)} 0 0 ${n2(d.h)} ${n2(x)} ${n2(H - base - d.h + d.up)} cm /I${at} Do Q EMC`)
    }
    const font = st.mono ? 'F3' : st.bold ? 'F2' : 'F1', bits = s.split(/([Ω\u2126]+)/)
    put(`BT ${ink} rg 1 0 0 1 ${n2(x)} ${n2(H - base)} Tm ${bits.map((b, i) => !b ? '' : i % 2 ? `/F4 ${st.size} Tf (${'W'.repeat(b.length)}) Tj` : `/${font} ${st.size} Tf ${literal(b)} Tj`).join(' ')} ET`)
  }
  function lines(all: string[], st: Style, x: number, from: number) { let at = from; for (const s of all) { const { up, down } = heights(s, st); write(s, st, x, at + up); at += up + down } }
  /** A block of text that may run on to the next page */
  function say(text: string, st: Style, after = 6) { for (const s of wrap(text, st, ROOM)) { const h = high([s], st); need(h); lines([s], st, SIDE, y); y += h } y += after }
  /** `with` is the room for the first thing below it, so a heading never stands alone at the foot of a page */
  function heading(text: string, size: number, below = 40) { const st = { size, bold: true }, l = wrap(text, st, ROOM), h = high(l, st); need(h + below); if (y > TOP) y += size * 0.7; lines(l, st, SIDE, y); y += h + 4 }
  const rule = (grey = 0.75) => put(`${grey} G 0.6 w ${SIDE} ${n2(H - y)} m ${n2(W - SIDE)} ${n2(H - y)} l S`)
  function table(columns: { name: string; w: number }[], rows: { cells: string[]; color?: string }[]) {
    const x = columns.map((_, i) => SIDE + columns.slice(0, i).reduce((s, c) => s + c.w, 0))
    const top = () => { columns.forEach((c, i) => write(c.name, { ...SMALL, bold: true }, x[i], y + 9)); y += 14; rule(0.3) }
    const split = rows.map(row => { const cells = row.cells.map((c, i) => { const l = wrap(c, BODY, columns[i].w - 8 - (row.color && i === columns.length - 1 ? 18 : 0)); return l.length > 12 ? [...l.slice(0, 12), '...'] : l }); return { ...row, cells, h: Math.max(...cells.map(c => high(c, BODY))) + 7 } })
    if (split[0]) need(14 + split[0].h); top()
    for (const row of split) {
      if (need(row.h)) top()
      row.cells.forEach((c, i) => {
        const last = !!row.color && i === columns.length - 1
        if (last) put(`${rgb(row.color!)} rg 0.08 0.1 0.17 RG 0.7 w ${n2(x[i])} ${n2(H - y - 13)} 12 7 re B`)
        lines(c, BODY, x[i] + (last ? 18 : 0), y + 3.5)
      })
      y += row.h; rule()
    }
    y += 6
  }

  page()
  const title = { size: 22, bold: true }, name = wrap(r.title, title, ROOM); lines(name, title, SIDE, y); y += high(name, title) + 2
  say(`${longDate(r.made)}. ${SAYS.by}.`, BODY, 10)
  if (r.picture) {
    const { width: w, height: h } = r.picture, k = Math.min(ROOM / w, 350 / h), [a, b] = [w * k, h * k], at = images.push(r.picture) - 1
    need(b + 20); put(`q ${n2(a)} 0 0 ${n2(b)} ${n2((W - a) / 2)} ${n2(H - y - b)} cm /I${at} Do Q`); y += b + 6
    if (r.wires.length) say(SAYS.picture, SMALL)
  } else if (r.parts.length) say(SAYS.noPicture, BODY)
  heading('Parts', 15)
  if (r.parts.length) table([{ name: 'How many', w: 58 }, { name: 'Part', w: 200 }, { name: 'Good to know', w: ROOM - 258 }], r.parts.map(p => ({ cells: [String(p.count), p.name, p.detail] }))); else say(SAYS.noParts, BODY)
  heading('Wires', 15, 70)
  if (!r.wires.length) say(SAYS.noWires, BODY)
  for (const g of r.wires) { heading(g.title, 11.5); table([{ name: 'Wire', w: 34 }, { name: 'From', w: 190 }, { name: 'To', w: 190 }, { name: 'Colour', w: ROOM - 414 }], g.list.map(w => ({ cells: [String(w.n), w.from, w.to, w.color], color: WIRE[w.color] }))) }
  heading('Code', 15)
  if (!r.code.length) say(SAYS.noCode, BODY)
  for (const f of r.code) {
    if (r.code.length > 1) heading(f.name, 11.5)
    f.lines.forEach((line, i) => {
      let col = 0; const flat = [...line].map(c => { if (c !== '\t') { col++; return c } const n = 2 - col % 2; col += n; return ' '.repeat(n) }).join('')
      wrap(flat, CODE, ROOM - GUTTER).forEach((s, k) => {
        const h = high([s], CODE); need(h)
        if (!k) { const n = String(i + 1); write(n, { size: 8, mono: true }, SIDE + GUTTER - 10 - n.length * 4.8, y + heights(s, CODE).up, '0.42 0.45 0.52') }
        lines([s], CODE, SIDE + GUTTER, y); y += h
      })
    })
    y += 6
  }
  pages.forEach((p, i) => { const s = `Page ${i + 1} of ${pages.length}`, grey = '0.3 0.32 0.4'; into = p; write(SAYS.by, SMALL, SIDE, H - 30, grey); write(s, SMALL, W - SIDE - width(s, SMALL), H - 30, grey) })

  // The file: numbered objects, then a list of where each one starts, counted in bytes
  const out: Uint8Array[] = [], starts: number[] = []; let size = 0
  const add = (x: string | Uint8Array) => { const b = typeof x === 'string' ? Uint8Array.from(x, c => c.charCodeAt(0)) : x; out.push(b); size += b.length }
  const object = (n: number, dict: string, data?: string | Uint8Array) => { starts[n] = size; add(`${n} 0 obj\n${dict}\n`); if (data !== undefined) { add('stream\n'); add(data); add('\nendstream\n') } add('endobj\n') }
  const PIC = 9, PAGE = PIC + images.length, two = (n: number) => String(n).padStart(2, '0'), m = r.made
  add('%PDF-1.5\n%\u00E2\u00E3\u00CF\u00D3\n')
  object(1, '<</Type /Catalog /Pages 2 0 R /Lang (en) /ViewerPreferences <</DisplayDocTitle true>>>>')
  object(2, `<</Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${PAGE + 2 * i} 0 R`).join(' ')}]>>`)
  object(3, `<</Title ${wideText(r.title)} /Creator (Banao) /Producer (Banao) /CreationDate (D:${m.getFullYear()}${two(m.getMonth() + 1)}${two(m.getDate())}${two(m.getHours())}${two(m.getMinutes())}${two(m.getSeconds())})>>`)
  ;['Helvetica', 'Helvetica-Bold', 'Courier'].forEach((f, i) => object(4 + i, `<</Type /Font /Subtype /Type1 /BaseFont /${f} /Encoding /WinAnsiEncoding>>`))
  object(7, '<</Type /Font /Subtype /Type1 /BaseFont /Symbol>>')
  object(8, `<</Font <</F1 4 0 R /F2 5 0 R /F3 6 0 R /F4 7 0 R>> /XObject <<${images.map((_, i) => `/I${i} ${PIC + i} 0 R`).join(' ')}>>>>`)
  images.forEach((g, i) => object(PIC + i, `<</Type /XObject /Subtype /Image /Width ${g.width} /Height ${g.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${g.jpeg.length}>>`, g.jpeg))
  pages.forEach((p, i) => { const text = p.join('\n'); object(PAGE + 2 * i, `<</Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources 8 0 R /Contents ${PAGE + 2 * i + 1} 0 R>>`); object(PAGE + 2 * i + 1, `<</Length ${text.length}>>`, text) })
  const list = size, count = starts.length
  add(`xref\n0 ${count}\n0000000000 65535 f \n${starts.slice(1).map(s => `${String(s).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<</Size ${count} /Root 1 0 R /Info 3 0 R>>\nstartxref\n${list}\n%%EOF\n`)
  return join(out, size)
}
/** Many pieces after each other */
function join(all: Uint8Array[], size: number) { const b = new Uint8Array(size); let at = 0; for (const x of all) { b.set(x, at); at += x.length } return b }
