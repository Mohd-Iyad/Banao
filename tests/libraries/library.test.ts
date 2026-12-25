import { beforeEach, describe, expect, it, vi } from 'vitest'
import { edit, project, setCode } from '../../src/app/store'
import { putLibrary } from '../../src/libraries/add'
import { addLibrary, fromZip, headersOf, includesOf, type Library, librariesOf, mainHeader, MOST, removeLibrary, shownOf, toCode, usedBy } from '../../src/libraries/library'
import { openZip } from '../../src/libraries/zip'
import { BLINKY, pack } from './pack'

const take = async (files: Record<string, string>) => { const r = await fromZip(pack(files)); if (!r.ok) throw new Error(r.why); return r.library }, why = async (files: Record<string, string>) => { const r = await fromZip(pack(files)); return r.ok ? '' : r.why }
const lib = (name: string, files: Record<string, string>): Library => ({ name, version: '', files })

describe('a .zip file', () => {
  it('gives its files, packed or not', async () => { const z = openZip(pack({ 'a.h': 'one', 'b/c.h': 'two' }))!; expect(z.map(f => f.name)).toEqual(['a.h', 'b/c.h']); expect(await Promise.all(z.map(async f => new TextDecoder().decode(await f.read())))).toEqual(['one', 'two']) })
  it('is null when it is something else, or cut short', () => { expect(openZip(new Uint8Array(9))).toBeNull(); expect(openZip(new Uint8Array(500))).toBeNull(); expect(openZip(pack({ 'a.h': 'one' }).slice(20))).toBeNull() })
  it('cannot hold more than it says', async () => { await expect(openZip(pack({ 'a.h': 'x'.repeat(5000) }, 10))![0].read()).rejects.toThrow(/longer/) })
})
describe('a library from a .zip file', () => {
  it('has its name, version and code, and no examples', async () => {
    const l = await take(BLINKY); expect(l).toMatchObject({ name: 'Blinky Light', version: '1.2.0', main: 'Blinky.h' }); expect(Object.keys(l.files).sort()).toEqual(['LICENSE', 'src/Blinky.cpp', 'src/Blinky.h', 'src/deep/twice.c', 'src/deep/twice.h'])
    expect(l.files['src/Blinky.h']).not.toContain('\r'); expect(headersOf(l)).toEqual(['Blinky.h', 'deep/twice.h']); expect(mainHeader(l)).toBe('Blinky.h')
  })
  it('may be of the old kind, without library.properties', async () => { const l = await take({ 'Old-1.0/Old.h': 'int old();', 'Old-1.0/Old.cpp': 'int old() { return 1; }', 'Old-1.0/utility/more.c': '' }); expect(l.name).toBe('Old'); expect(Object.keys(l.files)).toHaveLength(3); expect(headersOf(l)).toEqual(['Old.h']) })
  it('says why not', async () => {
    expect(await why({ 'cat.txt': 'meow' })).toMatch(/no Arduino library/); expect(await why({ 'a/library.properties': 'name=A', 'a/a.h': '', 'b/library.properties': 'name=B', 'b/b.h': '' })).toMatch(/more than one library/); expect(await why({ 'x/a/a.h': '', 'x/b/b.h': '' })).toMatch(/more than one library/)
    const big = await fromZip(pack({ 'a/a.h': 'x' }, MOST + 1)); expect(big).toMatchObject({ ok: false, why: expect.stringMatching(/too large/) }); expect(await fromZip(new Uint8Array(50))).toMatchObject({ ok: false, why: expect.stringMatching(/not a \.zip/) })
  })
  it('never gets a name that is a path', async () => { expect((await take({ 'a/library.properties': 'name=../../x<b>', 'a/a.h': '' })).name).not.toMatch(/[/\\<>]|^\./) })
})
describe('which libraries a sketch uses', () => {
  const a = lib('A', { 'src/A.h': '#include <B.h>\n#include <Wire.h>' }), b = lib('B', { 'B.h': '' }), c = lib('C', { 'C.h': '' })
  it('the ones it names, and the ones that those need', () => { expect(usedBy('#include <A.h>', [a, b, c])).toEqual([a, b]); expect(usedBy('// #include <C.h>\nint a;', [a, b, c])).toEqual([]); expect(includesOf([a, b])).toEqual(['B.h', 'Wire.h']) })
})
describe('in a project', () => {
  beforeEach(() => { setCode('void setup() {}'); edit(p => ({ ...p, code: p.code.slice(0, 1) })) })
  const file = (files: Record<string, string>) => ({ size: 1, arrayBuffer: async () => pack(files).buffer }) as unknown as File
  it('stays, packed, and comes out as it was', async () => {
    const l = await take(BLINKY), f = await toCode(l), p = addLibrary(project.value, f), back = JSON.parse(JSON.stringify(p)) as typeof p
    expect(await librariesOf(back)).toEqual([{ name: l.name, version: l.version, files: l.files }]); expect(shownOf(back)).toEqual([{ name: 'Blinky Light', version: '1.2.0', header: 'Blinky.h' }]); expect((await librariesOf(p))[0]).toBe((await librariesOf(p))[0])
    expect(removeLibrary(p, l.name).code).toEqual(project.value.code)
  })
  it('leaves a broken or odd one out', async () => {
    const f = await toCode(lib('Odd', { '../x.h': 'int a;' })), code = [...project.value.code, f, { name: 'a.library', text: '{"packed":"!!"}' }, { name: 'b.library', text: 'no' }, { name: 'notes.txt', text: '' }]; expect(await librariesOf({ code })).toEqual([])
  })
  it('is added once, and says what to write', async () => {
    expect(await putLibrary(file(BLINKY))).toEqual({ ok: true, say: 'Blinky Light is in your project. Write #include <Blinky.h> at the top of your code.' }); expect((await putLibrary(file(BLINKY))).say).toMatch(/replaced/); expect(shownOf(project.value)).toHaveLength(1)
  })
  it('has a limit', async () => {
    const noise = Array.from({ length: 1_900_000 }, () => String.fromCharCode(33 + Math.random() * 90)).join(''); expect(await putLibrary(file({ 'a/a.h': noise }))).toMatchObject({ ok: false, say: expect.stringMatching(/no room/) }); expect(shownOf(project.value)).toEqual([])
    expect(await putLibrary({ size: 9e7 } as File)).toMatchObject({ ok: false }); const bad = { size: 1, arrayBuffer: vi.fn().mockRejectedValue(new Error('gone')) } as unknown as File; expect(await putLibrary(bad)).toMatchObject({ ok: false, say: expect.stringMatching(/could not be read/) })
  })
})
