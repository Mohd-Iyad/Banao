import { deflateRawSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { match, namesFile, type Person } from '../../src/live/names'
import { openZip } from '../../src/live/zip'

const people = (...names: string[]): Person[] => names.map((name, i) => ({ id: `s${i + 1}`, name, email: '', phone: '', done: true }))
describe('the list of names', () => {
  it('opens in a table program, and never runs as a formula', () => {
    const [head, a, b] = namesFile([{ ...people('=HYPERLINK("x")')[0], done: false }, { id: 'b', name: 'Khan, Asha "A."', email: 'a@b.in', phone: '+919876543210', done: true }]).split('\r\n')
    expect(head).toBe('\uFEFFNumber,Name,File name,Email,WhatsApp,Finished'); expect(a).toBe(`1,"'=HYPERLINK(""x"")",1 =HYPERLINK( x ),,,Not yet`); expect(b).toBe('2,"Khan, Asha ""A.""","2 Khan, Asha A",a@b.in,+91 9876543210,Yes')
  })
})
describe('a certificate finds its student', () => {
  it('by the name, the number, or both', () => {
    const p = people('Asha', 'Ravi Kumar', 'José', 'अनीता')
    expect(match(['Certificates/ravi_kumar.PNG', 'asha-certificate.jpg', 'Jose.png', 'अनीता.png'], p)).toEqual(['s2', 's1', 's3', 's4'])
    expect(match(['1.png', 'Slide2.PNG', 'certificate (3).png', '10.png'], p)).toEqual(['s1', 's2', 's3', null])
    expect(match(['3 José.png', '1 Asha.png'], p)).toEqual(['s3', 's1'])
  })
  it('tells names apart that are alike', () => {
    const p = people('Asha', 'Asha Khan', 'Ravi', 'Ravi')
    expect(match(['Asha Khan.png', 'Asha.png'], p)).toEqual(['s2', 's1']); expect(match(['Ravi.png'], p), 'which Ravi?').toEqual([null]); expect(match(['4 Ravi.png', '3 Ravi.png'], p)).toEqual(['s4', 's3'])
  })
  it('rather asks than guesses', () => {
    const p = people('Ann', 'Ravi')
    expect(match(['Anniversary.png', 'Meera 2.png', 'photo.png', '.png'], p)).toEqual([null, null, null, null]); expect(match(['Ann old.png', 'Ann new.png'], p)).toEqual([null, null]); expect(match(['Ann.png', 'Ann (2).png'], p)).toEqual(['s1', null]); expect(match(['x.png'], [])).toEqual([null])
  })
})
/** A small ZIP file as other programs write it */
function zip(files: [string, string, boolean][]): Blob {
  const parts: Buffer[] = [], list: Buffer[] = []; let at = 0
  for (const [name, text, press] of files) {
    const n = Buffer.from(name), raw = Buffer.from(text), body = press ? deflateRawSync(raw) : raw, h = Buffer.alloc(30), c = Buffer.alloc(46)
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(press ? 8 : 0, 8); h.writeUInt32LE(body.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(n.length, 26)
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(press ? 8 : 0, 10); c.writeUInt32LE(body.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42)
    parts.push(h, n, body); list.push(c, n); at += 30 + n.length + body.length
  }
  const dir = Buffer.concat(list), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(files.length, 10); e.writeUInt32LE(dir.length, 12); e.writeUInt32LE(at, 16)
  return new Blob([new Uint8Array(Buffer.concat([...parts, dir, e]))])
}
describe('a ZIP file', () => {
  it('gives its files, without folders and hidden ones', async () => {
    const all = await openZip(zip([['a/', '', false], ['a/Asha.png', 'hello '.repeat(500), true], ['José.jpg', 'plain', false], ['__MACOSX/a/._Asha.png', 'x', false], ['.DS_Store', 'x', false]]))
    expect(all.map(f => f.name)).toEqual(['a/Asha.png', 'José.jpg']); const [a, b] = await Promise.all(all.map(f => f.read())); expect(await a.text()).toBe('hello '.repeat(500)); expect(a.type).toBe('image/png'); expect(await b.text()).toBe('plain')
  })
  it('that is broken is turned down', async () => {
    for (const bad of [new Blob([]), new Blob(['x'.repeat(100)]), (z => z.slice(0, z.size - 30))(zip([['a.png', 'x', false]]))]) await expect(openZip(bad)).rejects.toThrow()
  })
})
