// The card for files. Banao's own SD.h talks to it over the four SPI wires, one order at a time: open, write, read, close and so on.
// These orders are Banao's own and simpler than a real card's: the card itself looks after the names and the places.
// The real SD.h, on the simulated ESP32, speaks the language of a real card: realcard.ts.
import type { Resistor, Source } from '../../sim/circuit/types'
import { LIST } from '../spi-parts'
import { input } from './more-lights'
import { powered } from './power-check'
import { createCard, createSectors, type Entry } from './realcard'
import type { Branch, Kit, MakeModel } from './types'

interface Open { file: Entry; path: string; data: number[]; at: number; writes: boolean; adds: boolean; unsaved: number; next: number }
const READY = 0xa5, MOST_OPEN = 8, MOST_BYTES = 2_000_000
const SHORT = /^[^.\s]{1,8}(\.[^.\s]{1,3})?$/
const four = (n: number) => [n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255], number = (b: number[], i: number) => ((b[i] << 24 | b[i + 1] << 16 | b[i + 2] << 8 | b[i + 3]) >>> 0)
/** How long each order is, as soon as that can be known */
const LENGTH: Record<number, (m: number[]) => number> = {
  1: () => 2, 2: m => 3 + (m[2] ?? 1), 3: m => 3 + (m[2] ?? 1), 4: () => 3, 5: () => 2, 6: () => 2, 7: () => 6, 8: () => 2, 9: () => 2,
  10: m => 2 + (m[1] ?? 1), 11: m => 2 + (m[1] ?? 1), 12: m => 2 + (m[1] ?? 1), 13: m => 2 + (m[1] ?? 1), 14: () => 2, 15: () => 2, 16: m => 3 + (m[1] ?? 1) + (m[2 + (m[1] ?? 0)] ?? 1), 17: () => 1,
}
const words = (b: number[]) => new TextDecoder().decode(Uint8Array.from(b))
const sizeOf = (n: number) => n < 10_000 ? String(n) : `${Math.round(n / 1000)}K`

/** The files, and what the orders do with them. Works without a circuit. */
export function createDisk(files = new Map<string, Entry>()) {
  const open = new Map<number, Open>(); let short = true, count = Math.max(0, ...[...files.values()].map(f => f.saved)), long: string | null = null
  const key = (path: string) => path.split('/').filter(Boolean).join('/').toUpperCase()
  const parent = (k: string) => k.includes('/') ? files.get(k.slice(0, k.lastIndexOf('/')))?.folder === true : k !== ''
  const named = (path: string) => { const bad = short && path.split('/').filter(Boolean).find(n => !SHORT.test(n)); if (bad) long = bad; return !bad }
  const create = (path: string, folder: boolean): Entry | null => {
    const k = key(path); if (files.has(k) || !parent(k)) return null
    const clean = path.split('/').filter(Boolean).join('/'), e = { name: short ? clean.toUpperCase() : clean, folder, data: [], saved: ++count }; files.set(k, e); return e
  }
  const hold = (path: string, file: Entry, mode: number): number[] => {
    let h = 1; while (open.has(h)) h++; if (h > MOST_OPEN) return [0, 0, 0, 0, 0, 0]
    const data = mode === 2 ? [] : mode ? [...file.data] : file.data; if (mode === 2) file.data = []
    open.set(h, { file, path: key(path), data, at: mode ? data.length : 0, writes: mode > 0, adds: mode === 1, unsaved: 0, next: 0 }); return [h, ...four(data.length), +file.folder]
  }
  const save = (o: Open) => { if (o.unsaved) { o.file.data = [...o.data]; o.file.saved = ++count; o.unsaved = 0 } }
  const inside = (folder: string) => [...files].filter(([k]) => (k.includes('/') ? k.slice(0, k.lastIndexOf('/')) : '') === folder)
  const closeAll = () => open.clear()
  function answer(m: number[]): number[] {
    const [cmd] = m, path = () => words(m.slice(2, 2 + m[1])), o = open.get(m[1])
    switch (cmd) {
      case 1: closeAll(); short = !m[1]; long = null; return [1]
      case 2: {
        const p = words(m.slice(3)), k = key(p), mode = m[1]; if (!k) return mode ? [0, 0, 0, 0, 0, 0] : hold('', { name: '/', folder: true, data: [], saved: 0 }, 0)
        if (!named(p)) return [0, 0, 0, 0, 0, 0]
        const e = files.get(k) ?? (mode ? create(p, false) : null); return !e || e.folder && mode ? [0, 0, 0, 0, 0, 0] : hold(p, e, mode)
      }
      case 3: {
        if (!o?.writes || o.data.length > MOST_BYTES) return [0]
        if (o.adds) o.at = o.data.length
        for (const b of m.slice(3)) o.data[o.at++] = b
        o.unsaved = 1; return [m[2]]
      }
      case 4: { if (!o || o.file.folder) return [0]; const part = o.data.slice(o.at, o.at + m[2]); o.at += part.length; return [part.length, ...part] }
      case 5: return o && !o.file.folder ? [...four(o.at), ...four(o.data.length)] : [0, 0, 0, 0, 0, 0, 0, 0]
      case 6: return o && o.at < o.data.length ? [1, o.data[o.at]] : [0, 0]
      case 7: { if (!o || number(m, 2) > o.data.length) return [0]; o.at = number(m, 2); return [1] }
      case 8: if (o) save(o); return [+!!o]
      case 9: if (o) { save(o); open.delete(m[1]) } return [+!!o]
      case 10: { const p = path(); return [+(!key(p) || named(p) && files.has(key(p)))] }
      case 11: { const k = key(path()); return [+(files.get(k)?.folder === false && files.delete(k))] }
      case 12: { const p = path(); return [+(files.get(key(p))?.folder || named(p) && !!create(p, true))] }
      case 13: { const k = key(path()); return [+(files.get(k)?.folder === true && !inside(k).length && files.delete(k))] }
      case 14: { const e = o?.file.folder && inside(o.path)[o.next]; if (!o || !e) return [0, 0, 0, 0, 0, 0, 0]; o.next++; const n = [...new TextEncoder().encode(e[1].name.split('/').at(-1)!)].slice(0, 60); return [...hold(e[0], e[1], 0), n.length, ...n] }
      case 15: if (o) o.next = 0; return [+!!o]
      case 16: { const a = path(), b = words(m.slice(3 + m[1])), e = files.get(key(a)); if (!e || files.has(key(b)) || !parent(key(b))) return [0]; files.delete(key(a)); e.name = b.split('/').filter(Boolean).join('/'); files.set(key(b), e); return [1] }
      case 17: return four([...files.values()].reduce((n, f) => n + f.data.length, 0))
    }
    return []
  }
  return {
    answer, closeAll,
    /** The name that was too long for this board, once */
    get long() { return long },
    /** A file with something in it that is not on the card yet */
    unsaved: () => [...open.values()].find(o => o.unsaved),
    text: (path: string) => { const e = files.get(key(path)); return e && words(e.data) },
    /** For the paper: some lines with names and sizes, and then the end of the file that was saved last. Every line has the same length. */
    list(): string {
      const w = LIST.wide, all = [...files.values()], rows = all.slice(0, all.length > LIST.files ? LIST.files - 1 : LIST.files).map(f => f.name.slice(-12).padEnd(12) + (f.folder ? '  dir' : sizeOf(f.data.length).padStart(w - 12)))
      if (all.length > LIST.files) rows.push(`and ${all.length - rows.length} more`); if (!all.length) rows.push('None yet')
      const newest = all.filter(f => !f.folder && f.data.length).sort((a, b) => b.saved - a.saved)[0], end = newest ? words(newest.data.slice(-400)).replace(/\r/g, '').replace(/\n$/, '').split('\n').slice(-LIST.lines) : []
      return [...rows, ...Array<string>(LIST.files - rows.length).fill(''), ...end, ...Array<string>(LIST.lines - end.length).fill('')].map(r => r.slice(0, w).padEnd(w)).join('')
    },
  }
}

/** The board wrote something and did not save it for this long */
const UNSAVED_S = 4
export const sdcard: MakeModel = () => {
  let kit: Kit, out: Branch<Source>, load: Branch<Resistor>, bits = 0, got = 0, give = 0, msg: number[] = [], reply: number[] | null = null, waiting = 0, list = '', /** The board speaks the language of a real card */ real = false, first = false
  const power = powered({ name: 'SD card', min: 4.5, max: 5.5, signals: ['MISO', 'MOSI', 'SCK', 'CS'] }), pin = (p: string) => input(p, 'VCC'), cs = pin('CS'), sck = pin('SCK'), mosi = pin('MOSI')
  let files = new Map<string, Entry>(), disk = createDisk(files), sectors = createSectors(files), card = createCard(sectors), found = false; const inside = () => !!kit.control('card'), live = () => power.ok(kit) && inside()
  function byte() {
    // An order of Banao starts with a small number. A real board first waits for silence (0xFF), or gives an order from 0x40 on.
    if (first) { first = false; real = got >= 0x40 }
    if (real) { give = card.byte(got); return }
    if (!reply) { msg.push(got); const need = LENGTH[msg[0]]; if (!need) { msg = []; give = 0; return } if (msg.length >= need(msg)) { reply = [READY, ...disk.answer(msg)]; list = disk.list() } }
    give = reply?.shift() ?? 0
  }
  list = disk.list()
  return {
    build(k) {
      kit = k; if (!found) { found = true; files = k.keep('files', () => files); disk = createDisk(files); sectors = createSectors(files); card = createCard(sectors); list = disk.list() }
      load = k.resistor('VCC', 'GND', 330); k.resistor('CS', 'VCC', 100_000); for (const p of ['SCK', 'MOSI']) k.resistor(p, 'GND', 100_000)
      out = k.source('MISO', 'GND', 0, 100); out.dev.on = false; k.resistor('MISO', 'GND', 100_000)
    },
    control() { if (!inside()) disk.closeAll() },
    react() {
      const chosen = cs.look(kit), tick = sck.look(kit); mosi.look(kit); const on = live() && !cs.high; let volts = out.dev.volts
      if (chosen) { bits = got = 0; give = real ? 0xff : 0; first = true; card.select(); msg = []; reply = null; volts = real ? 3.3 : 0 }
      if (!power.ok(kit)) disk.closeAll()
      if (on && tick > 0) { got = (got << 1 | +mosi.high) & 255; if (++bits === 8) { byte(); bits = got = 0 } }
      else if (on && tick < 0) volts = give >> (7 - bits) & 1 ? 3.3 : 0
      if (on === out.dev.on && volts === out.dev.volts) return false
      out.dev.on = on; out.dev.volts = volts; return true
    },
    tick(dt) {
      power.tick(kit, dt); if (!live()) return
      const o = disk.unsaved(); waiting = o ? waiting + dt : 0
      if (disk.long) kit.trouble({ kind: 'file', level: 'warn', symptom: 'The card cannot make this file.', explain: `The name ${disk.long} is too long for an Uno. Use at most 8 letters, a point, and 3 letters, such as DATA.TXT.` })
      else if (o && waiting > UNSAVED_S) kit.trouble({ kind: 'file', level: 'warn', symptom: 'Your words are not on the card yet.', explain: `The board wrote to ${o.file.name}, but it did not save it. Add a line that closes the file, such as file.close();` })
    },
    read: () => (real && sectors.sync() && (list = disk.list()), { card: inside(), list: inside() ? list : '', broken: power.broken }),
    main: () => load,
    repair() { power.repair(); disk.closeAll(); kit.touch() },
  }
}
