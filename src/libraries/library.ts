// Arduino libraries that somebody adds to a project. Each is one more code file of the project, so it travels in the saved file.
import type { CodeFile, Project } from '../model/types'
import { openZip } from './zip.ts'

export interface Library { name: string; version: string; /** Path inside the library -> text */ files: Record<string, string>; /** The header that it says to use */ main?: string }
export type FromZip = { ok: true; library: Library } | { ok: false; why: string }

export const END = '.library'
/** Letters in one library. In a project they are packed, and together they have room for this many: a project file holds 2 MB. */
export const MOST = 8_000_000, MOST_ALL = 1_500_000
const CODE = /\.(h|hh|hpp|hxx|ipp|tpp|inc|inl|c|cc|cpp|cxx)$/i, HEADER = /\.(h|hh|hpp|hxx)$/i, SKIP = /(^|\/)(\.[^/]*|__MACOSX|examples?[^/]*|tests?|docs?|extras?|tools|scripts)\//i
const SOURCE = /\.(c|cc|cpp|cxx)$/i
const under = (p: string, dir: string) => p.startsWith(dir) ? p.slice(dir.length) : null

export async function fromZip(bytes: Uint8Array): Promise<FromZip> {
  const all = openZip(bytes), no = (why: string): FromZip => ({ ok: false, why }); if (!all) return no('This is not a .zip file, or it is damaged. Download it again.')
  const depth = (p: string) => p.split('/').length, notes = all.filter(f => /(^|\/)library\.properties$/.test(f.name) && !SKIP.test(f.name) && f.size < 1e5).sort((a, b) => depth(a.name) - depth(b.name))
  if (notes.length > 1 && depth(notes[1].name) === depth(notes[0].name)) return no('There is more than one library in this file. Add them one at a time.')
  const top = notes[0]?.name ?? all.map(f => f.name).filter(n => HEADER.test(n) && !SKIP.test(n)).sort((a, b) => depth(a) - depth(b))[0]
  if (!top) return no('There is no Arduino library in this file. It should have files that end in .h.')
  let dir = top.slice(0, top.lastIndexOf('/') + 1); if (!notes.length) dir = dir.replace(/(^|\/)src\/$/, '$1')
  if (!notes.length && all.some(f => HEADER.test(f.name) && !SKIP.test(f.name) && !f.name.startsWith(dir))) return no('There is more than one library in this file. Unpack it, and make a .zip file of the one folder that you need.')
  const text = new TextDecoder(), about: Record<string, string> = {}
  if (notes.length) for (const row of text.decode(await notes[0].read()).split(/\r?\n/)) { const i = row.indexOf('='); if (i > 0) about[row.slice(0, i).trim()] = row.slice(i + 1).trim() }
  const inSrc = all.some(f => under(f.name, `${dir}src/`) && HEADER.test(f.name))
  const wanted = all.filter(f => { const p = under(f.name, dir); return p && !SKIP.test(p) && (CODE.test(p) && (inSrc ? p.startsWith('src/') : !SOURCE.test(p) || /^(utility\/)?[^/]+$/.test(p)) || /^licen[cs]e(\.\w+)?$|^copying$/i.test(p)) })
  if (wanted.reduce((n, f) => n + f.size, 0) > MOST) return no(`This library is too large for Banao. It has more than ${MOST / 1e6} MB of code.`)
  if (!wanted.some(f => HEADER.test(f.name))) return no('There is no Arduino library in this file. It should have files that end in .h.')
  const files: Record<string, string> = {}
  try { for (const f of wanted) files[under(f.name, dir)!] = text.decode(await f.read()).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n') } catch { return no('This .zip file is damaged. Download it again.') }
  // Without a name of its own it has the name of its folder, such as Foo-main, or of its header
  const folder = dir.split('/').at(-2)?.replace(/[-_](main|master|v?\d[\w.]*)$/i, ''), header = Object.keys(files).find(p => HEADER.test(p))!.split('/').at(-1)!.replace(/\.\w+$/, '')
  return { ok: true, library: { name: plain(about.name || folder || header), version: (about.version ?? '').slice(0, 20), files, main: about.includes?.split(',')[0].trim() } }
}
const plain = (s: string) => s.replace(/[^\w .-]/g, '_').replace(/^[. ]+/, '').trim().slice(0, 40) || 'library'

/** What a project keeps of a library: what the list shows, and the files, packed */
interface Kept { version: string; header: string; packed: string }
export interface Shown { name: string; version: string; header: string }
const through = async (b: Uint8Array<ArrayBuffer>, by: CompressionStream | DecompressionStream) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(by as ReadableWritablePair<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>)).arrayBuffer())
const toBase = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s) }
export async function toCode(l: Library): Promise<CodeFile> {
  return { name: l.name + END, text: JSON.stringify({ version: l.version, header: mainHeader(l), packed: toBase(await through(new TextEncoder().encode(JSON.stringify(l.files)), new CompressionStream('deflate-raw'))) } satisfies Kept) }
}
const read = (f: CodeFile): Kept | null => { if (!f.name.endsWith(END)) return null; try { const k = JSON.parse(f.text) as Kept; return typeof k.packed === 'string' ? k : null } catch { return null } }
const nameOf = (f: CodeFile) => plain(f.name.slice(0, -END.length)), good = (p: string) => /^[\w .+\-/]+$/.test(p) && !p.split('/').some(s => s === '..' || s === '.' || !s)
const opened = new WeakMap<CodeFile, Promise<Library | null>>()
async function open(f: CodeFile): Promise<Library | null> {
  const k = read(f); if (!k) return null
  try {
    const from = new Blob([Uint8Array.from(atob(k.packed), c => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('deflate-raw')).pipeThrough(new TextDecoderStream()).getReader(); let text = ''
    for (;;) { const { done, value } = await from.read(); if (done) break; text += value; if (text.length > MOST * 1.5) { await from.cancel(); return null } }
    const files = JSON.parse(text) as Record<string, string>; return Object.entries(files).every(([p, t]) => typeof t === 'string' && good(p)) ? { name: nameOf(f), version: String(k.version ?? ''), files } : null
  } catch { return null }
}
type Code = Pick<Project, 'code'>
/** The libraries of a project, unpacked. The same file always gives the same object. */
export const librariesOf = async (p: Code): Promise<Library[]> => (await Promise.all(p.code.slice(1).map(f => { const o = opened.get(f) ?? open(f); opened.set(f, o); return o }))).filter(l => l !== null)
export const shownOf = (p: Code): Shown[] => p.code.slice(1).flatMap(f => { const k = read(f); return k ? [{ name: nameOf(f), version: String(k.version ?? ''), header: String(k.header ?? '') }] : [] })
export const removeLibrary = (p: Project, name: string): Project => ({ ...p, code: p.code.filter((f, i) => !i || f.name !== name + END) })
/** The same library again takes the place of the old one */
export const addLibrary = (p: Project, f: CodeFile): Project => ({ ...p, code: [...p.code.filter((x, i) => !i || x.name !== f.name), f] })

/** Folders where #include looks: src, or the library itself */
export const rootOf = (l: Library) => Object.keys(l.files).some(p => p.startsWith('src/') && HEADER.test(p)) ? 'src/' : ''
/** What a sketch can write after #include */
export const headersOf = (l: Library) => { const root = rootOf(l); return Object.keys(l.files).filter(p => HEADER.test(p) && p.startsWith(root)).map(p => p.slice(root.length)) }
/** The header that most people need: the one with the name of the library, or else the shortest name */
export function mainHeader(l: Library): string { const all = headersOf(l); if (l.main && all.includes(l.main)) return l.main; const bare = (s: string) => s.replace(/\.\w+$/, '').replace(/[^a-z0-9]/gi, '').toLowerCase(), top = all.filter(h => !h.includes('/')), long = (a: string, b: string) => b.length - a.length; return top.filter(h => bare(l.name).includes(bare(h))).sort(long)[0] ?? top.filter(h => bare(h).includes(bare(l.name))).sort(long).at(-1) ?? [...top].sort((a, b) => a.length - b.length)[0] ?? all[0] ?? '' }
const asks = (text: string) => [...text.matchAll(/^[ \t]*#[ \t]*include[ \t]*[<"]([^>"\n]+)[>"]/gm)].map(m => m[1])
/** Only the libraries that this code uses, and those that they use */
export function usedBy(code: string, all: Library[]): Library[] {
  const out: Library[] = [], look = (text: string) => { for (const h of asks(text)) { const l = all.find(l => headersOf(l).includes(h)); if (l && !out.includes(l)) { out.push(l); for (const [p, t] of Object.entries(l.files)) if (CODE.test(p)) look(t) } } }
  look(code); return out
}
/** Every #include in them, for the headers that Banao puts beside a sketch only when it needs them */
export const includesOf = (used: Library[]) => [...new Set(used.flatMap(l => Object.values(l.files).flatMap(asks)))]
