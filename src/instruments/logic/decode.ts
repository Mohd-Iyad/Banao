// Reads letters and numbers from the moments at which wires change. Pure functions: tests give them recordings of real programs.
// The rule: better "cannot read this" than letters that were never sent.

/** One wire between two moments, in seconds: how it was at the start, and every time it changed */
export interface Wave { start: boolean; from: number; to: number; edges: ArrayLike<number> }
export interface Item { from: number; to: number; kind: 'byte' | 'start' | 'stop' | 'address' | 'yes' | 'no'; value?: number; /** For an address: the board wants to read */ read?: boolean }
/** none: nothing to read yet. ok: `items` are what was sent. bad: `why`, and no items. */
export type Read = { is: 'none' } | { is: 'ok'; items: Item[] } | { is: 'bad'; why: string; /** A speed that does fit */ speed?: number }

export const SPEEDS = [300, 1200, 2400, 4800, 9600, 14400, 19200, 31250, 38400, 57600, 74880, 115200, 230400, 250000, 500000, 1000000]
/** This share of nonsense is enough to say that the settings are wrong */
const TOO_BAD = .1
const bad = (why: string, speed?: number): Read => ({ is: 'bad', why, ...(speed ? { speed } : {}) })
/** Where the first change after `t` is */
export function after(edges: ArrayLike<number>, t: number): number { let lo = 0, hi = edges.length; while (lo < hi) { const m = (lo + hi) >> 1; if (edges[m] > t) hi = m; else lo = m + 1 } return lo }
export const levelAt = (w: Wave, t: number) => after(w.edges, t) % 2 === 0 ? w.start : !w.start
/** The part of a wave between two moments */
export function cut(w: Wave, from: number, to: number): Wave { const a = after(w.edges, from), b = after(w.edges, to); return { start: a % 2 === 0 ? w.start : !w.start, from: Math.max(from, w.from), to: Math.min(to, w.to), edges: Array.prototype.slice.call(w.edges, a, b) } }

// ---- Serial: one start bit, 8 bits from the lowest, one stop bit ----

/** Frames from one start bit on. Stops after `most` of them. */
function frames(w: Wave, T: number, first: number, most: number): { items: Item[]; wrong: number; starts: number[] } {
  const { edges, start } = w, items: Item[] = [], starts: number[] = []; let wrong = 0, i = first
  while (i < edges.length && items.length + wrong < most) {
    const t0 = edges[i], end = t0 + 9.5 * T; if (end > w.to) break
    starts.push(i)
    let ok = true, byte = 0, k = i + 1, high = false
    for (let bit = 0; bit < 10; bit++) {
      for (const at = t0 + (bit + .5) * T; k < edges.length && edges[k] <= at; k++) {
        // Every change lies where a bit begins. The clocks of the two sides may differ a little, which adds up.
        const n = Math.round((edges[k] - t0) / T); if (n < 1 || Math.abs(edges[k] - t0 - n * T) > T * (.12 + .035 * n)) ok = false
        high = !high
      }
      if (bit === 0 ? high : bit === 9 && !high) ok = false
      if (high && bit > 0 && bit < 9) byte |= 1 << (bit - 1)
    }
    if (ok) items.push({ from: t0, to: t0 + 10 * T, kind: 'byte', value: byte }); else wrong++
    // The next start bit is the next time the wire goes down
    for (; k < edges.length && (edges[k] < t0 + 9.3 * T || (k % 2 === 0) !== start); k++);
    i = k
  }
  return { items, wrong, starts }
}
interface Letters { items: Item[]; wrong: number; /** It cannot be known where a letter begins */ unsure?: boolean }
function serialAt(w: Wave, speed: number): Letters {
  const T = 1 / speed, { edges, start } = w, falls: number[] = [], first = start ? 0 : 1
  if (first >= edges.length) return { items: [], wrong: 0 }
  // The recording can begin in the middle of a letter. After a rest, the wire goes down for a start bit and nothing else.
  for (let i = first; i < edges.length; i += 2) {
    if (edges[i] - (i ? edges[i - 1] : w.from) > 9.5 * T) { falls.length = 0; falls.push(i); break }
    if (edges[i] - w.from < 11 * T || !falls.length) falls.push(i)
    if (edges[i] - w.from > 700 * T) break
  }
  let from = falls[0]
  if (falls.length > 1) {
    // Without a rest, every way to begin is followed until all of them agree. Letters before that moment would be a guess.
    const all = falls.map(i => frames(w, T, i, 60)), clean = all.filter(f => !f.wrong && f.items.length), left = clean.length ? clean : all, common = left[0].starts.find(i => left.every(f => f.starts.includes(i)))
    if (common === undefined) return { ...left[0], unsure: true }
    from = common
  }
  return frames(w, T, from, Infinity)
}
/** Every pulse lasts 2 bits, or 3, or 4...: the real speed is that much lower */
function tooFast(w: Wave, T: number): boolean {
  const n: number[] = []; for (let i = 1; i < w.edges.length && n.length < 2000; i++) { const d = (w.edges[i] - w.edges[i - 1]) / T; if (d < 9.5) n.push(Math.round(d)) }
  return n.length >= 4 && new Set(n).size > 1 && [2, 3, 5, 7].some(k => n.every(x => x % k === 0))
}
/** The same pulse again and again, such as PWM or a clock */
function steady(w: Wave): boolean {
  const { edges } = w; if (edges.length < 20) return false
  for (let i = 3; i < edges.length; i++) { const d = edges[i] - edges[i - 1], was = edges[i - 2] - edges[i - 3]; if (Math.abs(d - was) > .02 * was + 2e-7) return false }
  return true
}
const fits = (w: Wave, speed: number) => { const { items, wrong, unsure } = serialAt(w, speed); return !unsure && items.length > 0 && wrong < TOO_BAD * (items.length + wrong) && !tooFast(w, 1 / speed) }
/** The speed that somebody seems to talk at, or null */
export function findSpeed(whole: Wave): number | null {
  const w = whole.edges.length > 1500 ? cut(whole, whole.edges[whole.edges.length - 1500], whole.to) : whole, long: number[] = []
  for (let i = 1; i < w.edges.length; i++) long.push(w.edges[i] - w.edges[i - 1])
  long.sort((a, b) => a - b)
  // The shortest pulse is one bit. The very shortest can be something else, such as the moment the port was switched on.
  for (const bit of new Set([long[2], long[Math.floor(long.length * .1)], long[0]])) {
    const near = SPEEDS.map(s => ({ s, off: Math.abs(Math.log(bit * s)) })).filter(x => x.off < .06).sort((a, b) => a.off - b.off), hit = near.find(x => serialAt(w, x.s).items.length > 1 && fits(w, x.s))
    if (hit) return hit.s
  }
  return null
}
export function readSerial(w: Wave, speed: number): Read {
  if (w.edges.length < 2) return { is: 'none' }
  if (steady(w)) return bad('The same pulse comes again and again. That is not Serial.')
  const { items, wrong, unsure } = serialAt(w, speed)
  if (!items.length && !wrong) return { is: 'none' }
  if (!items.length || wrong >= TOO_BAD * (items.length + wrong) || tooFast(w, 1 / speed)) return bad('The speed is not right, or this wire does not carry Serial.', findSpeed(w) ?? undefined)
  return unsure ? bad('The letters come without a pause, so nobody can tell where one begins. Click Restart to record from the start.') : { is: 'ok', items }
}

// ---- I2C: two wires. Data only moves while the clock is LOW, except to say start and stop. ----

export function readI2C(data: Wave, clock: Wave): Read {
  const items: Item[] = []; let sda = data.start, scl = clock.start, i = 0, j = 0, wrong = 0, good = 0, started = false, clocks = 0
  let bits: boolean[] = [], first = false, active = false, from = 0, ended = 0, empty = true
  while (i < data.edges.length || j < clock.edges.length) {
    const a = data.edges[i] ?? Infinity, b = clock.edges[j] ?? Infinity
    // At the same moment: the clock goes down first, then the data moves, then the clock goes up
    if (b < a || b === a && scl) {
      j++; scl = !scl
      if (scl) { clocks++; if (active) bits.push(sda) } else if (active) {
        if (bits.length === 0) from = b
        if (bits.length === 8) ended = b
        if (bits.length === 9) {
          const value = bits.slice(0, 8).reduce((v, x) => v * 2 + +x, 0); good++; empty = false
          items.push(first ? { from, to: ended, kind: 'address', value: value >> 1, read: (value & 1) === 1 } : { from, to: ended, kind: 'byte', value }, { from: ended, to: b, kind: bits[8] ? 'no' : 'yes' })
          first = false; bits = []; from = b
        }
      }
    } else {
      i++; sda = !sda; if (!scl) continue
      // One clock comes before every new start and stop, and it carries no bit
      if (active && (bits.length > 1 || empty)) wrong++
      items.push({ from: a, to: a, kind: sda ? 'stop' : 'start' }); bits = []; empty = true; active = first = !sda; if (active) { started = true; from = a }
    }
  }
  if (!clocks && !started) return { is: 'none' }
  if (!started) return clocks < 18 ? { is: 'none' } : bad('Nobody says start on these wires. Maybe data and clock are swapped, or this is not I2C.')
  if (wrong && wrong >= TOO_BAD * (good + wrong)) return bad('This does not look like I2C. Maybe data and clock are swapped.')
  return good ? { is: 'ok', items } : { is: 'none' }
}

// ---- SPI and shiftOut: one bit each time the clock goes up (or down) ----

export interface SpiLook { /** Read when the clock goes up */ up: boolean; /** The first bit is the highest one */ top: boolean }
export function readSpi(clock: Wave, data: Wave, select: Wave | null, look: SpiLook): Read {
  const at: number[] = []; for (let i = clock.start === look.up ? 1 : 0; i < clock.edges.length; i += 2) at.push(clock.edges[i])
  if (at.length < 2) return { is: 'none' }
  const gaps = at.slice(1).map((t, i) => t - at[i]).sort((a, b) => a - b), usual = gaps[gaps.length >> 1], groups: number[][] = []; let key = -1
  for (let i = 0; i < at.length; i++) {
    if (select && levelAt(select, at[i])) { key = -1; continue }
    // With a select wire, each time it goes down is a new group. Without one, a long rest ends the group.
    const k = select ? after(select.edges, at[i]) : key < 0 ? 0 : key + +(at[i] - at[i - 1] > 20 * usual)
    if (k !== key || !groups.length) groups.push([]); key = k; groups.at(-1)!.push(at[i])
  }
  if (!groups.length) return { is: 'none' }
  const items: Item[] = []; let wrong = 0, good = 0
  groups.forEach((g, n) => {
    const startCut = n === 0 && (select ? !levelAt(select, clock.from) && after(select.edges, g[0]) === 0 : g[0] - clock.from < 20 * usual), endCut = n === groups.length - 1 && (select ? !levelAt(select, clock.to) : clock.to - g.at(-1)! < 20 * usual)
    if (startCut && !endCut) g = g.slice(g.length % 8)
    else if (startCut) return
    if (g.length % 8 && !endCut) wrong++
    for (let i = 0; i + 8 <= g.length; i += 8) {
      let v = 0, ok = true
      for (let b = 0; b < 8; b++) {
        if (levelAt(data, g[i + b])) v |= 1 << (look.top ? 7 - b : b)
        // Data has one chance to change between two readings
        if (b && after(data.edges, g[i + b]) - after(data.edges, g[i + b - 1]) > 1) ok = false
      }
      if (ok) { good++; items.push({ from: g[i] - usual / 2, to: g[i + 7] + usual / 2, kind: 'byte', value: v }) } else wrong++
    }
  })
  if (wrong && wrong >= TOO_BAD * (good + wrong)) return bad(select ? 'The bits do not come in groups of 8. Check which wire is which.' : 'The bits do not come in groups of 8. Check which wire is which, or choose the select wire too.')
  return good ? { is: 'ok', items } : { is: 'none' }
}

// ---- What to write in the boxes ----

export type Style = 'letters' | 'numbers' | 'hex'
const two = (v: number) => v.toString(16).toUpperCase().padStart(2, '0')
export function write(v: number, style: Style): string {
  if (style === 'numbers') return String(v); if (style === 'hex') return `0x${two(v)}`
  return v > 32 && v < 127 ? String.fromCharCode(v) : v === 32 ? 'space' : v === 10 ? '\\n' : v === 13 ? '\\r' : v === 9 ? '\\t' : `0x${two(v)}`
}
export const label = (x: Item, style: Style): string => x.kind === 'byte' ? write(x.value!, style) : x.kind === 'address' ? `0x${two(x.value!)} ${x.read ? 'read' : 'write'}` : ({ start: 'Start', stop: 'Stop', yes: 'ok', no: 'no answer' })[x.kind]
/** All of it as one line of text */
export function line(items: Item[], style: Style): string {
  let out = ''
  for (const x of items) {
    if (x.kind === 'byte') out += style === 'letters' ? x.value! >= 32 && x.value! < 127 ? String.fromCharCode(x.value!) : x.value === 10 || x.value === 13 ? x.value === 10 ? ' ⏎ ' : '' : ` ${write(x.value!, 'hex')} ` : `${write(x.value!, style)} `
    else if (x.kind === 'address') out += `  [${label(x, style)}] `
    else if (x.kind === 'no') out += '(no answer) '
  }
  return out.replace(/ {3,}/g, '  ').trim()
}
