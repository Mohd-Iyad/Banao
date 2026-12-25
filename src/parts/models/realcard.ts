// The language of a real memory card over SPI, and the sectors behind it. The real SD.h of the ESP32 speaks this one.
// The card is a FAT16 disk of only 16 MB: asking how full it is reads the whole table, and that must not take long. Its sectors are made from the files that the paper shows, and what a program writes goes back into them.
export interface Entry { name: string; folder: boolean; data: number[]; saved: number }

const SECTOR = 512, SECTORS = 32_768, PER = 8, FAT = 1, FAT_SIZE = 16, ROOT = FAT + 2 * FAT_SIZE, ROOT_SIZE = 32, DATA = ROOT + ROOT_SIZE, CLUSTERS = Math.floor((SECTORS - DATA) / PER), CLUSTER = SECTOR * PER
/** As on a card from a shop, the disk begins some way in, and the very first sector says where: the SD library of the ESP8266 wants that. */
const START = 64, CARD = SECTORS + 1024
const ROW = 32, FOLDER = 0x10, LABEL = 0x08, LONG = 0x0f, GONE = 0xe5, LAST = 0xffff, FIRST_DAY = 0x21
/** Where the 13 letters of a long name are in its row */
const LETTERS = [1, 3, 5, 7, 9, 14, 16, 18, 20, 22, 24, 28, 30]
const EMPTY = new Uint8Array(SECTOR), view = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength), ascii = (s: string) => Array.from(s, c => c.charCodeAt(0))
const latin = (b: Uint8Array) => String.fromCharCode(...b)
const sumOf = (short: Uint8Array) => short.reduce((n, c) => ((n & 1) << 7) + (n >> 1) + c & 255, 0)

export function createSectors(files: Map<string, Entry>) {
  let all = new Map<number, Uint8Array>(), next = 2, touched = new Set<number>(), kept = new Map<string, { at: number; size: number }>(), dirty = false
  const put = (at: number, bytes: ArrayLike<number>) => { for (let i = 0; i * SECTOR < bytes.length; i++) { const b = new Uint8Array(SECTOR); b.set(Array.prototype.slice.call(bytes, i * SECTOR, (i + 1) * SECTOR)); all.set(at + i, b) } }
  /** The second table is a copy of the first, as on every real card */
  const read = (n: number) => all.get(n) ?? (n >= FAT + FAT_SIZE && n < ROOT ? all.get(n - FAT_SIZE) : undefined) ?? EMPTY, sectorOf = (cluster: number) => DATA + (cluster - 2) * PER
  const link = (c: number) => view(read(FAT + (c >> 8))).getUint16((c & 255) * 2, true)
  function setLink(c: number, to: number) { const n = FAT + (c >> 8); let b = all.get(n); if (!b) all.set(n, b = new Uint8Array(SECTOR)); view(b).setUint16((c & 255) * 2, to, true) }
  /** Room for this many bytes in a row. 0: nothing to keep */
  function take(size: number) { const n = Math.ceil(size / CLUSTER), first = next; if (!n || next + n > CLUSTERS + 2) return 0; for (let i = 0; i < n; i++) setLink(next, ++next - first < n ? next : LAST); return first }

  function row(short: Uint8Array, kind: number, at: number, size: number) { const b = new Uint8Array(ROW), v = view(b); b.set(short); b[11] = kind; v.setUint16(16, FIRST_DAY, true); v.setUint16(24, FIRST_DAY, true); v.setUint16(26, at, true); v.setUint32(28, size, true); return b }
  function rows(name: string, n: number, kind: number, at: number, size: number): Uint8Array[] {
    const cut = name.lastIndexOf('.'), base = cut > 0 ? name.slice(0, cut) : name, end = cut > 0 ? name.slice(cut + 1) : '', plain = /^[A-Z0-9_-]{1,8}(\.[A-Z0-9_-]{1,3})?$/.test(name)
    const clean = (s: string) => s.toUpperCase().replace(/[^A-Z0-9_-]/g, '_'), tail = `~${n}`, short = Uint8Array.from(ascii((plain ? base : clean(base).slice(0, 8 - tail.length) + tail).padEnd(8) + clean(end).slice(0, 3).padEnd(3)))
    const last = row(short, kind, at, size); if (plain) return [last]
    const units = ascii(name), parts = Math.ceil(units.length / LETTERS.length), sum = sumOf(short)
    return [...Array.from({ length: parts }, (_, i) => {
      const k = parts - i, b = new Uint8Array(ROW), v = view(b); b[0] = k | (i ? 0 : 0x40); b[11] = LONG; b[13] = sum
      LETTERS.forEach((p, j) => { const u = (k - 1) * LETTERS.length + j; v.setUint16(p, u < units.length ? units[u] : u === units.length ? 0 : 0xffff, true) }); return b
    }), last]
  }
  /** Everything in one folder, and then the folders inside it. Gives the rows of the folder itself. */
  function folder(key: string, up: number, self: number): Uint8Array[] {
    const list: Uint8Array[] = self ? [row(Uint8Array.from(ascii('.'.padEnd(11))), FOLDER, self, 0), row(Uint8Array.from(ascii('..'.padEnd(11))), FOLDER, up, 0)] : []; let n = 0
    for (const [k, e] of files) {
      if ((k.includes('/') ? k.slice(0, k.lastIndexOf('/')) : '') !== key) continue
      const name = e.name.split('/').at(-1)!; n++
      if (!e.folder) { const at = take(e.data.length); if (at) put(sectorOf(at), e.data); kept.set(k, { at, size: e.data.length }); list.push(...rows(name, n, 0x20, at, at ? e.data.length : 0)); continue }
      // A folder of up to 100 names, as large as it needs to be
      const inside = [...files.keys()].filter(x => x.startsWith(`${k}/`)).length, at = take(CLUSTER * Math.max(1, Math.ceil((inside + 1) * 6 * ROW / CLUSTER))); if (!at) continue
      put(sectorOf(at), folder(k, self, at).flatMap(r => [...r])); list.push(...rows(name, n, FOLDER, at, 0))
    }
    return list
  }
  /** Reads the files out of the sectors again */
  function walk(names: Uint8Array, key: string, path: string, out: Map<string, Entry>, deep: number) {
    let long = ''; const v = view(names)
    for (let p = 0; p + ROW <= names.length && names[p]; p += ROW) {
      const kind = names[p + 11]; if (names[p] === GONE) { long = ''; continue }
      if (kind === LONG) { long = LETTERS.map(l => v.getUint16(p + l, true)).filter(u => u && u !== 0xffff).map(u => String.fromCharCode(u)).join('') + long; continue }
      const low = names[p + 12], base = latin(names.subarray(p, p + 8)).trimEnd(), end = latin(names.subarray(p + 8, p + 11)).trimEnd(), was = long; long = ''
      if (kind & LABEL || names[p] === 0x2e) continue
      const name = was || (low & 8 ? base.toLowerCase() : base) + (end && `.${low & 16 ? end.toLowerCase() : end}`), full = path ? `${path}/${name}` : name, k = full.toUpperCase(), at = v.getUint16(p + 26, true), size = v.getUint32(p + 28, true)
      const old = files.get(k), folder = !!(kind & FOLDER), chain: number[] = []; for (let c = at; c >= 2 && c < CLUSTERS + 2 && chain.length < (folder ? 16 * PER : Math.ceil(size / CLUSTER) * PER); c = link(c)) for (let i = 0; i < PER; i++) chain.push(sectorOf(c) + i)
      if (folder) { out.set(k, old?.folder ? old : { name: full, folder, data: [], saved: 0 }); if (deep < 8) walk(join(chain), k, full, out, deep + 1); continue }
      const same = kept.get(k); kept.set(k, { at, size })
      if (old && !old.folder && same?.at === at && same.size === size && !chain.some(s => touched.has(s))) { out.set(k, old); continue }
      out.set(k, { name: full, folder, data: Array.from(join(chain).subarray(0, size)), saved: 0 })
    }
  }
  const table = () => { const b = new Uint8Array(SECTOR), v = view(b); b[446 + 4] = 0x06; v.setUint32(446 + 8, START, true); v.setUint32(446 + 12, SECTORS, true); b[510] = 0x55; b[511] = 0xaa; return b }
  let first: Uint8Array = table()
  const join = (list: number[]) => { const b = new Uint8Array(list.length * SECTOR); list.forEach((s, i) => b.set(read(s), i * SECTOR)); return b }

  return {
    read: (n: number) => n >= START ? read(n - START) : n ? EMPTY : first,
    write(n: number, b: Uint8Array) { if (n >= START) { all.set(n - START, b); touched.add(n - START); dirty = true } else if (!n) first = b },
    /** Makes the sectors from the files, as they are now */
    fresh() {
      all = new Map(); next = 2; touched = new Set(); kept = new Map(); dirty = false; first = table(); setLink(0, 0xfff8); setLink(1, LAST)
      const b = new Uint8Array(SECTOR), v = view(b); b.set([0xeb, 0x3c, 0x90, ...ascii('BANAO   ')]); v.setUint16(11, SECTOR, true); b[13] = PER; v.setUint16(14, FAT, true); b[16] = 2; v.setUint16(17, ROOT_SIZE * SECTOR / ROW, true)
      b[21] = 0xf8; v.setUint16(22, FAT_SIZE, true); v.setUint16(24, 63, true); v.setUint16(26, 255, true); v.setUint32(28, START, true); v.setUint16(19, SECTORS, true); b[36] = 0x80; b[38] = 0x29; v.setUint32(39, 0x42414e41, true); b.set(ascii('BANAO      FAT16   '), 43); b[510] = 0x55; b[511] = 0xaa
      put(ROOT, folder('', 0, 0).slice(0, ROOT_SIZE * SECTOR / ROW).flatMap(r => [...r])); all.set(0, b)
    },
    /** Puts what was written into the files. True: something may look different now. */
    sync(): boolean {
      if (!dirty) return false; dirty = false
      if (view(read(0)).getUint16(22, true) !== FAT_SIZE) return false // made new in another way: the paper keeps what it had
      const out = new Map<string, Entry>(); let newest = Math.max(0, ...[...files.values()].map(f => f.saved))
      walk(join(Array.from({ length: ROOT_SIZE }, (_, i) => ROOT + i)), '', '', out, 0); touched.clear(); files.clear()
      for (const [k, e] of out) { if (!e.saved) e.saved = ++newest; files.set(k, e) }
      return true
    },
  }
}

const crc16 = (b: Uint8Array) => { let c = 0; for (const x of b) { c = (c >> 8 | c << 8) & 0xffff; c ^= x; c ^= (c & 255) >> 4; c ^= c << 12 & 0xffff; c ^= (c & 255) << 5 } return c & 0xffff }
const SIZE = CARD / 1024 - 1, BLOCK = 0xfe, MORE = 0xfc, END = 0xfd, TAKEN = 0x05, IDLE = 1, UNKNOWN = 4, OUTSIDE = 0x40
const ABOUT = [0x40, 0x0e, 0, 0x32, 0x5b, 0x59, 0, SIZE >> 16 & 63, SIZE >> 8 & 255, SIZE & 255, 0x7f, 0x80, 0x0a, 0x40, 0, 1], MAKER = [0x42, ...ascii('BNBANAO'), 0x10, 0, 0, 0, 1, 1, 0x91, 1]

/** One byte in, the next byte out. 0xFF is silence. */
export function createCard(disk: Pick<ReturnType<typeof createSectors>, 'read' | 'write' | 'fresh' | 'sync'>) {
  let out: ArrayLike<number> = [], at = 0, order: number[] = [], idle = true, app = false, reads = -1, writes = -1, many = false, data: Uint8Array | null = null, got = 0
  const say = (b: ArrayLike<number>) => { out = b; at = 0 }
  const block = (b: ArrayLike<number>) => { const d = Uint8Array.from(b), c = crc16(d), all = new Uint8Array(d.length + 4); all[0] = 0xff; all[1] = BLOCK; all.set(d, 2); all[d.length + 2] = c >> 8; all[d.length + 3] = c & 255; return all }
  function obey([first, a, b, c, d]: number[]) {
    const n = first & 63, x = (a << 24 | b << 16 | c << 8 | d) >>> 0, mine = app, ok = +idle, answer = (r: number, ...more: number[]) => say([0xff, r, ...more]); app = false; reads = -1; writes = -1; data = null
    if (mine && n === 41) { idle = false; return answer(0) }
    if (mine && (n === 23 || n === 42)) return answer(ok)
    switch (n) {
      case 0: idle = true; disk.sync(); disk.fresh(); return answer(IDLE)
      case 8: return answer(ok, 0, 0, 1, d)
      case 9: return answer(ok, ...block(ABOUT))
      case 10: return answer(ok, ...block(MAKER))
      case 12: case 16: case 32: case 33: case 38: case 59: return answer(ok)
      case 13: return answer(ok, 0)
      case 17: case 18: if (x >= CARD) return answer(OUTSIDE); if (n === 18) reads = x + 1; return answer(ok, ...block(disk.read(x)))
      case 24: case 25: if (x >= CARD) return answer(OUTSIDE); writes = x; many = n === 25; return answer(ok)
      case 55: app = true; return answer(ok)
      case 58: return answer(ok, idle ? 0x40 : 0xc0, 0xff, 0x80, 0)
    }
    answer(ok | UNKNOWN)
  }
  return {
    /** The board turned to the card, or away from it */
    select() { say([]); order = []; reads = -1; writes = -1; data = null },
    byte(b: number): number {
      if (data) {
        if (got < SECTOR) data[got] = b
        if (++got === SECTOR + 2) { if (writes < CARD) disk.write(writes++, data); data = null; if (!many) writes = -1; say([TAKEN, 0]) }
      } else if (writes >= 0 && !order.length && b === (many ? MORE : BLOCK)) { data = new Uint8Array(SECTOR); got = 0; say([]) }
      else if (writes >= 0 && !order.length && many && b === END) { writes = -1; say([0xff, 0]) }
      else if (order.length || (b & 0xc0) === 0x40) { order.push(b); if (order.length === 6) { const o = order; order = []; obey(o) } }
      if (at >= out.length && reads >= 0 && reads < CARD) say(block(disk.read(reads++)))
      return at < out.length ? out[at++] : 0xff
    },
  }
}
