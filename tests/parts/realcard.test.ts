// The memory card in the language of a real one: orders, sectors, and files that come out again
import { describe, expect, it } from 'vitest'
import { createCard, createSectors, type Entry } from '../../src/parts/models/realcard'

const DISK = 64, bytes = (s: string) => [...new TextEncoder().encode(s)], file = (name: string, data: number[], saved = 1): [string, Entry] => [name.toUpperCase(), { name, folder: false, data, saved }]
function setup(list: [string, Entry][] = []) {
  const files = new Map(list), sectors = createSectors(files), card = createCard(sectors)
  /** Sends an order and gives its answer, and `more` bytes after it */
  const ask = (n: number, x = 0, more = 0) => { card.select(); let r = 0xff; for (const b of [n | 0x40, x >>> 24, x >> 16 & 255, x >> 8 & 255, x & 255, 1]) r = card.byte(b); for (let i = 0; r & 0x80 && i < 9; i++) r = card.byte(0xff); return [r, ...Array.from({ length: more }, () => card.byte(0xff))] }
  const block = (n: number, x: number, size = 512) => { const all = ask(n, x, size + 4), from = all.indexOf(0xfe) + 1; return Uint8Array.from(all.slice(from, from + size)) }
  const write = (x: number, b: ArrayLike<number>) => { expect(ask(24, x)).toEqual([0]); card.byte(0xfe); let r = 0; for (const c of [...Array.from(b), 0xff, 0xff]) r = card.byte(c); expect(r & 31).toBe(5); expect(card.byte(0xff)).toBe(0); expect(card.byte(0xff)).toBe(0xff) }
  const start = () => { expect(ask(0)).toEqual([1]); expect(ask(8, 0x1aa, 4)).toEqual([1, 0, 0, 1, 0xaa]); expect(ask(55)).toEqual([1]); expect(ask(41, 0x40100000)).toEqual([0]); expect(ask(58, 0, 4)[1] & 0x40).toBe(0x40) }
  return { files, sectors, card, ask, block, write, start }
}

describe('a real memory card', () => {
  it('starts as one, and says how large it is', () => {
    const c = setup(); c.start(); const about = c.block(9, 0, 16); expect(about[0] >> 6).toBe(1); expect(((about[7] & 63) << 16 | about[8] << 8 | about[9]) + 1 << 10).toBe(33_792); expect(c.ask(60)).toEqual([4]); expect(c.ask(17, 33_792)).toEqual([0x40])
  })
  it('has a FAT16 disk with the files, also with long names and in folders', () => {
    const long = Array.from({ length: 5000 }, (_, i) => i & 255), c = setup([file('A.TXT', bytes('hello')), ['LOGS', { name: 'logs', folder: true, data: [], saved: 0 }], file('logs/data-of-today.csv', long, 2)]); c.start()
    const first = c.block(17, 0); expect([first[450], first[454], first[510], first[511]]).toEqual([6, DISK, 0x55, 0xaa])
    const boot = c.block(17, DISK); expect([boot[510], boot[511]]).toEqual([0x55, 0xaa]); expect(boot[16]).toBe(2); expect(c.block(17, DISK + 17)).toEqual(c.block(17, DISK + 1)); expect(String.fromCharCode(...c.block(17, DISK + 33).subarray(0, 11))).toBe('A       TXT')
    // Written once as it is: everything must come out the same
    for (const n of [0, 1, 33, ...Array.from({ length: 40 }, (_, i) => 65 + i)]) c.write(DISK + n, c.block(17, DISK + n)); expect(c.sectors.sync()).toBe(true)
    expect([...c.files.values()].map(f => [f.name, f.folder, f.data.length])).toEqual([['A.TXT', false, 5], ['logs', true, 0], ['logs/data-of-today.csv', false, 5000]]); expect(c.files.get('LOGS/DATA-OF-TODAY.CSV')!.data).toEqual(long)
  })
  it('a file that grows and one that goes away change the paper', () => {
    const c = setup([file('A.TXT', bytes('hello')), file('B.TXT', bytes('bye'))]); c.start(); const root = c.block(17, DISK + 33), data = c.block(17, DISK + 65)
    data.set(bytes('hello you')); root[28] = 9; root[32] = 0xe5; c.write(DISK + 65, data); c.write(DISK + 33, root); c.sectors.sync()
    expect([...c.files.keys()]).toEqual(['A.TXT']); expect(String.fromCharCode(...c.files.get('A.TXT')!.data)).toBe('hello you'); expect(c.sectors.sync()).toBe(false)
  })
  it('reads and writes many sectors in one go', () => {
    const c = setup(); c.start(); expect(c.ask(25, 1000)).toEqual([0]); for (const v of [7, 8]) { c.card.byte(0xfc); let r = 0; for (let i = 0; i < 514; i++) r = c.card.byte(v); expect(r).toBe(5); c.card.byte(0xff) } c.card.byte(0xfd)
    expect(c.ask(13, 0, 1)).toEqual([0, 0]); const all = c.ask(18, 1000, 2 * 516); expect(all.filter(b => b === 7).length).toBeGreaterThanOrEqual(512); expect(all.filter(b => b === 8).length).toBeGreaterThanOrEqual(512)
    let r = 0; for (const b of [76, 0, 0, 0, 0, 1]) r = c.card.byte(b); for (let i = 0; r & 0x80 && i < 9; i++) r = c.card.byte(0xff); expect(r).toBe(0)
  })
})
