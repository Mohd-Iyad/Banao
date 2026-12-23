// Reads three things from the linked program: its bytes (HEX), how much memory it uses, and which line each address came from.
import type { LineMap, Program } from './types.ts'

/** Program bytes from Intel HEX text */
export function readHex(hex: string): Uint8Array {
  const parts: [number, Uint8Array][] = []; let base = 0, end = 0
  for (const row of hex.split(/\r?\n/)) {
    if (row[0] !== ':') continue
    const b = Uint8Array.from({ length: (row.length - 1) >> 1 }, (_, i) => parseInt(row.slice(1 + i * 2, 3 + i * 2), 16)), n = b[0], type = b[3]
    if (type === 0) { const at = base + (b[1] << 8 | b[2]); parts.push([at, b.subarray(4, 4 + n)]); end = Math.max(end, at + n) }
    else if (type === 2) base = (b[4] << 8 | b[5]) << 4
    else if (type === 4) base = (b[4] << 8 | b[5]) * 65536
  }
  const bytes = new Uint8Array(end).fill(0xff); for (const [at, data] of parts) bytes.set(data, at)
  return bytes
}

const text = (b: Uint8Array, at: number) => { let e = at; while (b[e]) e++; return new TextDecoder().decode(b.subarray(at, e)) }
interface Section { address: number; size: number; data: Uint8Array }
export function readSections(elf: Uint8Array): Map<string, Section> {
  const v = new DataView(elf.buffer, elf.byteOffset, elf.byteLength), out = new Map<string, Section>()
  const table = v.getUint32(32, true), each = v.getUint16(46, true), count = v.getUint16(48, true), at = (i: number) => table + i * each
  const names = elf.subarray(v.getUint32(at(v.getUint16(50, true)) + 16, true))
  for (let i = 1; i < count; i++) {
    const h = at(i), size = v.getUint32(h + 20, true), from = v.getUint32(h + 16, true), empty = v.getUint32(h + 4, true) === 8
    out.set(text(names, v.getUint32(h, true)), { address: v.getUint32(h + 12, true), size, data: empty ? new Uint8Array() : elf.subarray(from, from + size) })
  }
  return out
}
/** Bytes of RAM taken before the program starts */
export const ramUsed = (s: Map<string, Section>) => ['.data', '.bss', '.noinit'].reduce((n, k) => n + (s.get(k)?.size ?? 0), 0)

/** Where the variables end, and where the address stands of the end of what the program asks for while it runs. For telling when memory is full. */
export function memoryOf(elf: Uint8Array, s: Map<string, Section>): Program['memory'] {
  const end = Math.max(0, ...['.data', '.bss', '.noinit'].map(k => s.get(k)).filter(x => x?.size).map(x => (x!.address & 0xffff) + x!.size)), t = s.get('.symtab')?.data, names = s.get('.strtab')?.data; let heap = 0
  if (t && names) { const v = new DataView(t.buffer, t.byteOffset, t.byteLength); for (let p = 0; p + 16 <= t.length; p += 16) if (text(names, v.getUint32(p, true)) === '__brkval') { heap = v.getUint32(p + 4, true) & 0xffff; break } }
  return { end, heap }
}

interface Row { address: number; file: string; line: number }
/** Runs of rows from .debug_line (DWARF 2 to 4), each ended by the first address after it. Also the file names of each unit, by where it starts. */
function readRuns(d: Uint8Array): { runs: { rows: Row[]; end: number }[]; units: Map<number, string[]> } {
  const v = new DataView(d.buffer, d.byteOffset, d.byteLength), runs: { rows: Row[]; end: number }[] = [], units = new Map<number, string[]>(); let p = 0
  const uleb = () => { let r = 0, s = 0, b; do { b = d[p++]; r |= (b & 127) << s; s += 7 } while (b & 128); return r }
  const sleb = () => { let r = 0, s = 0, b; do { b = d[p++]; r |= (b & 127) << s; s += 7 } while (b & 128); return s < 32 && b & 64 ? r | -1 << s : r }
  const str = () => { const s = text(d, p); while (d[p++]); return s }
  while (p + 4 < d.length) {
    const start = p, unitEnd = p + 4 + v.getUint32(p, true), version = v.getUint16(p + 4, true), code = p + 10 + v.getUint32(p + 6, true)
    p += 10; const step = d[p++]; if (version >= 4) p++
    p++; const lineBase = v.getInt8(p++), lineRange = d[p++], opBase = d[p++], lengths = [0, ...d.subarray(p, p + opBase - 1)]; p += opBase - 1
    while (d[p]) str()
    p++; const files = ['']; while (d[p]) { files.push(str()); uleb(); uleb(); uleb() }
    units.set(start, files); p = code
    let address = 0, file = 1, line = 1, rows: Row[] = []
    const row = () => rows.push({ address, file: files[file] ?? '', line })
    while (p < unitEnd) {
      const op = d[p++]
      if (op >= opBase) { const n = op - opBase; address += Math.floor(n / lineRange) * step; line += lineBase + n % lineRange; row() }
      else if (op === 0) {
        const size = uleb(), next = p + size, sub = d[p++]
        if (sub === 1) { runs.push({ rows, end: address }); rows = []; address = 0; file = 1; line = 1 }
        else if (sub === 2) address = size === 5 ? v.getUint32(p, true) : v.getUint16(p, true)
        else if (sub === 3) files.push(str())
        p = next
      } else if (op === 1) row()
      else if (op === 2) address += uleb() * step
      else if (op === 3) line += sleb()
      else if (op === 4) file = uleb()
      else if (op === 8) address += Math.floor((255 - opBase) / lineRange) * step
      else if (op === 9) { address += v.getUint16(p, true); p += 2 }
      else for (let i = 0; i < lengths[op]; i++) uleb()
    }
    p = unitEnd
  }
  return { runs, units }
}

interface Call { from: number; to: number; file: string; line: number }
/** Places where gcc copied one part into another, with the line that asked for it (.debug_info, DWARF 2 to 4), outer ones first */
function readCalls(s: Map<string, Section>, units: Map<number, string[]>): Call[] {
  const d = s.get('.debug_info')?.data, ab = s.get('.debug_abbrev')?.data, ranges = s.get('.debug_ranges')?.data, calls: Call[] = []; if (!d || !ab) return calls
  const v = new DataView(d.buffer, d.byteOffset, d.byteLength), rv = ranges && new DataView(ranges.buffer, ranges.byteOffset, ranges.byteLength)
  const uleb = (b: Uint8Array, c: { p: number }) => { let r = 0, k = 0, x; do { x = b[c.p++]; r += (x & 127) * 2 ** k; k += 7 } while (x & 128); return r }
  for (let unit = 0; unit + 11 < d.length;) {
    const end = unit + 4 + v.getUint32(unit, true), version = v.getUint16(unit + 4, true), size = d[unit + 10], c = { p: unit + 11 }
    const kinds = new Map<number, [number, [number, number][]]>(), a = { p: v.getUint32(unit + 6, true) }
    for (let code; code = uleb(ab, a);) { const tag = uleb(ab, a), list: [number, number][] = []; a.p++; for (;;) { const n = uleb(ab, a), f = uleb(ab, a); if (!n && !f) break; list.push([n, f]) } kinds.set(code, [tag, list]) }
    const word = (n: number) => { const x = n === 1 ? d[c.p] : n === 2 ? v.getUint16(c.p, true) : v.getUint32(c.p, true); c.p += n; return x }
    const value = (form: number): number => {
      if (form === 0x01) return word(size)
      if (form === 0x0b || form === 0x0c || form === 0x11) return word(1)
      if (form === 0x05 || form === 0x12) return word(2)
      if (form === 0x06 || form === 0x13 || form === 0x0e || form === 0x17) return word(4)
      if (form === 0x10) return word(version === 2 ? size : 4)
      if (form === 0x07 || form === 0x14 || form === 0x20) { c.p += 8; return 0 }
      if (form === 0x0d || form === 0x0f || form === 0x15) return uleb(d, c)
      if (form === 0x08) { while (d[c.p++]); return 0 }
      if (form === 0x19) return 1
      if (form === 0x16) return value(uleb(d, c))
      const n = form === 0x0a ? word(1) : form === 0x03 ? word(2) : form === 0x04 ? word(4) : form === 0x09 || form === 0x18 ? uleb(d, c) : NaN
      if (Number.isNaN(n)) throw new Error(`debug form ${form}`)
      c.p += n; return 0
    }
    let base = 0, files: string[] = []
    while (c.p < end) {
      const kind = kinds.get(uleb(d, c)); if (!kind) continue
      const at: Record<number, number> = {}; let length = false
      for (const [name, form] of kind[1]) { at[name] = value(form); if (name === 0x12) length = form !== 0x01 }
      if (kind[0] === 0x11) { base = at[0x11] ?? 0; files = units.get(at[0x10]) ?? [] }
      if (kind[0] !== 0x1d) continue
      const add = (from: number, to: number) => { if (from > 0 && to > from) calls.push({ from, to, file: files[at[0x58]] ?? '', line: at[0x59] }) }
      if (at[0x55] !== undefined && rv) for (let p = at[0x55], b = base; ; p += size * 2) { const get = (o: number) => size === 2 ? rv.getUint16(o, true) : rv.getUint32(o, true), x = get(p), y = get(p + size); if (!x && !y) break; if (x === 2 ** (8 * size) - 1) b = y; else add(b + x, b + y) }
      else if (at[0x11] !== undefined) add(at[0x11], length ? at[0x11] + at[0x12] : at[0x12])
    }
    unit = end
  }
  return calls
}

/** Which student line runs at each address. Board code used inside a student line counts as that line. */
export function lineMap(sections: Map<string, Section>, lineCount: number): LineMap {
  const data = sections.get('.debug_line')?.data; if (!data) return [[0, 0]]
  const isSketch = (f: string) => f.endsWith('sketch.ino'), marks: LineMap = [[0, 0]]
  // Parts the linker threw away are left at address 0, where only the start-up table really is
  const { runs: all, units } = readRuns(data), calls = readCalls(sections, units).filter(c => isSketch(c.file))
  const runs = all.filter(r => r.rows.length && r.rows[0].address > 0 && r.end > r.rows[0].address && r.rows.some(x => isSketch(x.file))).sort((a, b) => a.rows[0].address - b.rows[0].address)
  for (const run of runs) {
    let line = 0
    for (const r of run.rows) { line = isSketch(r.file) ? r.line : calls.findLast(c => c.from <= r.address && r.address < c.to)?.line ?? line; if (line > lineCount) line = 0; if (r.address < run.end) marks.push([r.address, line]) }
    marks.push([run.end, 0])
  }
  // One entry per address (the last one counts), and none that repeats the line before it
  return marks.filter((m, i) => m[0] !== marks[i + 1]?.[0]).filter((m, i, a) => !i || m[1] !== a[i - 1][1])
}
/** The line running at a byte address */
export function lineAt(map: LineMap, address: number) { let lo = 0, hi = map.length - 1, line = 0; while (lo <= hi) { const m = (lo + hi) >> 1; if (map[m][0] <= address) { line = map[m][1]; lo = m + 1 } else hi = m - 1 } return line }
