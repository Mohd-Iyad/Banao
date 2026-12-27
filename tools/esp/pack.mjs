// Makes the folder that the browser downloads from: node pack.mjs <out> [one of the newer boards]
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { promisify } from 'node:util'
import { brotliCompress, constants } from 'node:zlib'
import { BOARDS as NAMES, HERE, NEWER } from './common.mjs'
import { manifest, NOT_OURS } from './manifest.mjs'
import { trim } from './reach.mjs'
const out = resolve(process.argv[2]), only = process.argv[3], BOARDS = only ? [only] : Object.keys(NAMES).filter(b => !NEWER.includes(b)), squeeze = promisify(brotliCompress); mkdirSync(out, { recursive: true }); mkdirSync(join(HERE, 'squeezed'), { recursive: true })
const hash = b => createHash('sha256').update(b).digest('hex'), short = f => f.replace(/^files\//, '')
const files = new Map(), alone = {}, packs = [], needs = {}, paths = {}, firstNames = {}
const awb = list => { const t = Buffer.from(JSON.stringify(list.map(([p, d]) => ({ p, n: d.length })))), n = Buffer.alloc(4); n.writeUInt32LE(t.length); return Buffer.concat([Buffer.from('AWB1'), n, t, ...list.map(x => x[1])]) }
const unawb = b => { const n = b.readUInt32LE(4), list = JSON.parse(b.subarray(8, 8 + n)); let at = 8 + n; return list.map(e => [e.p, b.subarray(at, at += e.n)]) }
for (const board of BOARDS) {
  const { m, index, over, gone, read } = manifest(board), B = NAMES[board]
  const add = (data, ext) => { const b = Buffer.from(data), sha256 = hash(b), file = `files/${sha256.slice(0, 32)}.${ext}`; over.set(file, b); return { file, size: b.length, sha256 } }
  const tried = Object.assign({}, ...readdirSync(join(HERE, 'collect')).filter(f => f.startsWith(board)).map(f => JSON.parse(readFileSync(join(HERE, 'collect', f)))))
  // Headers: a small bundle with what every sketch opens. The rest is found by name.
  const known = new Map(index.files.map(([d, p, h, s]) => [`${index.dirs[d]}/${p}`, h])), data = new Map()
  for (const ref of m.headers) for (const [p, d] of unawb(read(ref.file))) if (!NOT_OURS(p) && !gone(p)) data.set(p, d)
  const root = index.dirs.push('') - 1; for (const [p, d] of data) if (!known.has(p)) { const r = add(d, 'h'); index.files.push([root, p.slice(1), r.sha256.slice(0, 32), r.size]); known.set(p, r.sha256.slice(0, 32)) }
  // Banao tells students to choose DOIT ESP32 DEVKIT V1. It is the same as the general board, and also names its light.
  if (B === 'esp32') { const p = [...data.keys()].find(p => p.endsWith('/variants/esp32/pins_arduino.h')); data.set(p, Buffer.from(data.get(p).toString().replace(/#include <stdint.h>/, '$&\nstatic const uint8_t LED_BUILTIN = 2;\n#define BUILTIN_LED LED_BUILTIN\n#define LED_BUILTIN LED_BUILTIN'))); if (!data.get(p).includes('LED_BUILTIN = 2')) throw new Error('no place for LED_BUILTIN') }
  const real = p => p.split('/').reduce((a, x) => { if (x === '..') a.pop(); else if (x && x !== '.') a.push(x); return a }, []).map(x => `/${x}`).join('')
  const opened = k => tried[k].opened.filter(p => p.startsWith('/')).map(real).filter(p => known.has(p) || data.has(p)), text = p => (data.get(p) ?? read(`files/${known.get(p)}.h`))
  const core = new Set([...opened(''), ...opened('+')]), ends = new Map(); for (const p of data.keys()) { const parts = p.split('/'); for (let i = 1; i < parts.length; i++) { const e = parts.slice(i).join('/'); ends.set(e, [...ends.get(e) ?? [], p]) } }
  // A question like __has_include(<x.h>) must still get the same answer
  for (const p of core) for (const [, n] of text(p).toString('latin1').matchAll(/__has_include(?:_next)?\s*\(\s*[<"]([^>"]+)[>"]/g)) for (const q of ends.get(n) ?? []) core.add(q)
  m.headers = [add(awb([...core].filter(p => data.has(p) || known.has(p)).sort().map(p => [p, text(p)])), 'awb')]
  // Linking: whole libraries that no sketch of ours can reach are left out of the index
  const lazy = JSON.parse(read(m.link.lazy.index.file)); const cut = trim(lazy, m, read, board); m.link.lazy.index = add(JSON.stringify(lazy), 'json')
  const names = [...new Set(Object.values(tried).flatMap((_, i, all) => all[i].opened.filter(p => p.startsWith('/')).map(real)))].filter(p => known.has(p) && !core.has(p)), number = new Map(names.map((p, i) => [p, i]))
  paths[board] = names.map(p => p.slice(1)); needs[board] = Object.fromEntries(Object.keys(tried).filter(k => k && k !== '+').map(k => [k, opened(k).filter(p => number.has(p)).map(p => number.get(p))]))
  m.headerIndex = add(JSON.stringify(index), 'json'); m.packVersion = `banao-1-${hash(JSON.stringify(m)).slice(0, 8)}`
  const put = (group, name, bytes) => { if (files.has(name) || !bytes) return; files.set(name, bytes); if (!group) { alone[name] = `${B}-${name.slice(0, 12)}.pack`; return } let p = packs.find(p => p.name === group); if (!p) packs.push(p = { name: group, list: [] }); p.list.push(name) }
  const f = name => read(`files/${name}`)
  put(`${B}.pack`, `boards/${board}.json`, Buffer.from(JSON.stringify(m)))
  for (const t of Object.values(m.tools)) { put(`${B}.pack`, short(t.js.file), read(t.js.file)); put(null, short(t.wasm.file), read(t.wasm.file)) }
  for (const r of [...m.headers, m.headerIndex, m.link.lazy.index, ...m.link.files, ...m.output.images ?? [], ...m.output.eboot ? [m.output.eboot] : []]) put(`${B}.pack`, short(r.file), read(r.file))
  put(null, short(m.link.lazy.base.file), read(m.link.lazy.base.file))
  // Each library brings only what the ones before it did not bring
  const order = ['', '+', 'WiFi.h', 'ESP8266WiFi.h', 'Wire.h', 'SPI.h', ...Object.keys(tried)]
  const wanted = k => [...tried[k].files.filter(n => n.startsWith('files/') && !n.endsWith('.awb') && !n.endsWith('.json')).map(short).filter(n => !n.endsWith('.h')), ...opened(k).filter(p => !core.has(p)).map(p => `${known.get(p)}.h`)]
  for (const k of new Set(order)) if (tried[k]) for (const n of wanted(k)) put(!k || k === '+' ? `${B}.pack` : `${B}-${k.replace(/\W/g, '_')}.pack`, n, f(n))
  for (const l of m.libraries) for (const o of [...l.objects ?? [], ...l.archive ? [l.archive] : []]) put(`${B}-lib-${l.name.replace(/\W/g, '_')}.pack`, short(o.file), read(o.file))
  // What no test asked for, in pieces of about 600 KB
  let n = 0, full = 0; const rest = (name, kind) => { if (files.has(name)) return; const b = f(name); if (!b) return; if (full > 1.2e6) { n++; full = 0 } full += b.length; put(`${B}-more-${kind}-${n}.pack`, name, b) }
  for (const a of lazy.archives) for (const x of a.members) rest(`${x.h}.o`, 'code')
  n = full = 0; for (const [, , h] of index.files) rest(`${h}.h`, 'headers')
  firstNames[board] = [`${B}.pack`, ...['cc1plus', 'as', 'ld'].map(t => alone[short(m.tools[t].wasm.file)]), alone[short(m.link.lazy.base.file)]]
  console.log(board, 'bundle', core.size, 'of', data.size, 'headers', (m.headers[0].size / 1e6).toFixed(2), 'MB; members cut', cut)
}
// Fonts of U8g2 and U8x8, as bytes. The very large ones (Chinese and Korean) are left out.
const fonts = {}, clib = join(HERE, 'libraries/U8g2/U8g2-2.36.19/src/clib'), fontPacks = new Map()
for (const file of ['u8g2_fonts.c', 'u8x8_fonts.c']) for (const part of readFileSync(join(clib, file), 'latin1').split(/^(?=const uint8_t )/m).slice(1)) {
  const [, name, size] = /^const uint8_t (\w+)\[(\d+)\]/.exec(part); if (+size > 20000) continue
  const bytes = []; for (const [, s] of part.slice(part.indexOf('=')).matchAll(/"((?:\\.|[^"\\])*)"/gs)) for (const [, oct, hex, esc, ch] of s.matchAll(/\\([0-7]{1,3})|\\x([0-9a-fA-F]+)|\\(.)|([^\\])/gs)) bytes.push(oct ? parseInt(oct, 8) : hex ? parseInt(hex, 16) : esc ? ({ n: 10, t: 9, r: 13, a: 7, b: 8, f: 12, v: 11 }[esc] ?? esc.charCodeAt(0)) : ch.charCodeAt(0))
  while (bytes.length < +size) bytes.push(0); if (bytes.length !== +size) { console.log('font?', name, size, bytes.length); continue }
  const kind = name.slice(0, 4); let i = 0; while ((fontPacks.get(`font-${kind}-${i}.pack`)?.at ?? 0) > 5e5) i++
  const g = `font-${kind}-${i}`
  const p = fontPacks.get(`${g}.pack`) ?? fontPacks.set(`${g}.pack`, { at: 0, list: [] }).get(`${g}.pack`); fonts[name] = [`${g}.pack`, p.at, bytes.length]; p.at += bytes.length; p.list.push(Buffer.from(bytes))
}
const sizes = {}, sums = {}, write = async (name, b) => { const kept = join(HERE, 'squeezed', hash(b)), z = existsSync(kept) ? readFileSync(kept) : await squeeze(b, { params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_LGWIN]: 24, [constants.BROTLI_PARAM_SIZE_HINT]: b.length } }); writeFileSync(kept, z); sizes[name] = z.length; sums[name] = hash(z).slice(0, 8); writeFileSync(join(out, name), z) }
await Promise.all([...Object.entries(alone).map(([n, to]) => write(to, files.get(n))), ...packs.map(p => write(p.name, Buffer.concat(p.list.map(n => files.get(n))))), ...[...fontPacks].map(([n, p]) => write(n, Buffer.concat(p.list)))])
const first = Object.fromEntries(BOARDS.map(b => [b, firstNames[b].reduce((n, f) => n + sizes[f], 0)]))
const LIST = only ? `list-${NAMES[only]}.pack` : 'list.pack'
await write(LIST, Buffer.from(JSON.stringify({ first, alone, sums, packs: packs.map(p => ({ name: p.name, files: p.list.map(n => [n, files.get(n).length]) })), needs, paths, fonts })))
for (const b of BOARDS) console.log(b, 'first program', (first[b] / 1e6).toFixed(2), 'MB:', firstNames[b].map(f => `${f} ${(sizes[f] / 1e6).toFixed(2)}`).join(', '))
console.log('list', sizes[LIST], Object.entries(sizes).filter(([n]) => !Object.values(firstNames).flat().includes(n)).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([n, s]) => `${n} ${(s / 1e6).toFixed(2)}`).join(', '))
console.log(Object.keys(sizes).length, 'files', (Object.values(sizes).reduce((a, b) => a + b) / 1e6).toFixed(1), 'MB in all')
