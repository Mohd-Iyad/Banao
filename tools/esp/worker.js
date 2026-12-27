// The worker that src/compiler/real.ts starts: arduino-wasm, reading the packed files that pack.mjs makes.
// Weak computers decide its shape: big work happens in workers that are closed again, and files are handed over, not copied.
import { compileFirmware } from 'arduino-wasm/compile'
import { CALLS, CALLS_8266, chipMap } from '../../src/compiler/elf.ts'
import { includesOf } from '../../src/libraries/library.ts'

const helper = file => new Worker(new URL(/* @vite-ignore */ file, import.meta.url), { type: 'module' }), json = b => JSON.parse(new TextDecoder().decode(b))
/** Asks a helper one thing and waits for `done` */
const ask = (w, message, give, hear) => new Promise((done, fail) => {
  w.onmessage = ({ data }) => 'got' in data ? hear(data.got) : 'error' in data ? fail(new Error(data.error)) : done(data.done)
  w.onerror = e => fail(new Error(e.message ?? 'a helper stopped')); w.postMessage(message, give)
})

/** `get(message)`: one unpacked file. A few helpers at a time, and none when there is nothing left to unpack. */
function unpacker(onBytes) {
  const most = navigator.hardwareConcurrency > 4 ? 4 : 2, free = [], waiting = []; let busy = 0
  const next = () => {
    if (!waiting.length) { if (!busy) for (const w of free.splice(0)) w.terminate(); return }
    if (busy >= most) return
    const { message, done, fail } = waiting.shift(), w = free.pop() ?? helper('unpack.js'); busy++
    ask(w, message, [], onBytes).then(r => { free.push(w); done(r) }, e => { w.terminate(); fail(e) }).finally(() => { busy--; next() })
  }
  return message => new Promise((done, fail) => { waiting.push({ message, done, fail }); next() })
}

/** `base`: address of the folder, ending in /. `onBytes(n)`: hears what arrives. */
async function openPack(base, listName, onBytes) {
  // The compiler keeps some answers by address, so each list has an address of its own
  const own = `${base}${listName}/`, get = unpacker(onBytes), list = json(await get({ url: `${base}${listName}` }))
  const file = (name, program) => get({ url: `${base}${name}?${list.sums[name]}`, keep: true, program })
  /** File name -> [the pack it is in, first byte, length] */
  const inside = new Map(), packs = new Map()
  for (const p of list.packs) { let at = 0; for (const [name, length] of p.files) { inside.set(name, [p.name, at, length]); at += length } }
  const pack = name => { let p = packs.get(name); if (!p) { packs.set(name, p = file(name)); p.catch(() => packs.delete(name)) } return p }
  const part = async (name, at, length) => new Uint8Array(await pack(name), at, length)
  /** Looks like the answer of a server to arduino-wasm, without the copies that a real one makes */
  const fetch = async url => {
    const name = url.slice(own.length).replace(/^files\//, ''), place = inside.get(name), alone = list.alone[name], ok = { ok: true, headers: new Headers() }
    if (name === 'index.json') return { ...ok, json: async () => ({ boards: Object.fromEntries(Object.keys(list.needs).map(b => [b, `boards/${b}.json`])) }) }
    if (alone) return name.endsWith('.wasm') ? { ...ok, program: await file(alone, true) } : { ...ok, all: new Uint8Array(await file(alone)) }
    if (!place) return { ok: false, status: 404 }
    const all = await part(...place); return { ...ok, all, json: async () => json(all) }
  }
  /** Big fonts travel one group at a time, only those that the code names */
  async function fonts(board, code) {
    const names = [...new Set(code.match(/\bu8[gx][28]_font_\w+/g) ?? [])].filter(n => list.fonts[n]); if (!names.length) return []
    const body = await Promise.all(names.map(async n => { const [group, at, length] = list.fonts[n], d = await part(group, at, length); return `extern "C" const unsigned char ${n}[${length}] ${board === 'nodemcu' ? `__attribute__((section(".text.${n}")))` : ''} = {${d.join()}};` }))
    return [{ path: 'fonts.cpp', content: `${body.join('\n')}\n` }]
  }
  return async (board, code, libs) => {
    const needs = list.needs[board], used = [...new Set([...[...code.matchAll(/^[ \t]*#[ \t]*include[ \t]*[<"]([^>"]+)[>"]/gm)].map(m => m[1]), ...includesOf(libs)].flatMap(h => needs[h] ?? []))]
    // The compiler asks again for each header that is not there yet. Naming them here gets all of them at once.
    const hint = used.length ? `\n// ${used.map(i => `__has_include(<${list.paths[board][i]}>)`).join(' ')}` : ''
    // Added libraries. There is no C compiler here, so files in C go through the one for C++ too.
    const added = libs.flatMap(l => Object.entries(l.files).map(([p, content]) => ({ path: `lib/${l.name}/${p.replace(/\.c$/i, '.c.cpp')}`, content })))
    return compileFirmware({ board, files: [{ path: 'sketch.ino', content: code + hint }, ...added, ...await fonts(board, code)] }, { packBaseUrl: own, fetch, usePch: false, cacheStorage: false, keepIntermediates: true, executor: pool })
  }
}

/** A tool that stops by itself, and not because of the code, has run out of memory. The student must not get the blame. */
const NO_MEMORY = 'memory', gaveUp = r => r.code === -1 || /^(?! *\d* \|).*(out of memory allocating|virtual memory exhausted)/m.test(r.output)
/** Tools at the same time, each in a worker of its own. Each can take 300 MB, so a computer with less memory gets fewer. */
const cores = navigator.hardwareConcurrency ?? 2, room = navigator.deviceMemory ?? 4, POOL = room < 8 || cores < 4 ? 1 : room > 8 && cores >= 8 ? 4 : 2
let busy = 0; const line = []
const place = async () => { if (busy >= POOL) await new Promise(r => line.push(r)); else busy++ }, leave = () => { const next = line.shift(); if (next) next(); else busy-- }
/** After trouble with memory: once more, with nothing beside it */
let alone = Promise.resolve()
const pool = { size: POOL, async run(...a) {
  await alone.catch(() => {}); await place(); let e
  try { return await run(...a) } catch (x) { e = x } finally { leave() }
  if (POOL === 1 || e.message !== NO_MEMORY) throw e
  return alone = alone.catch(() => {}).then(async () => { while (busy) await new Promise(r => setTimeout(r, 50)); return run(...a) })
} }
async function run({ name, module, js }, argv, opts) {
  // A part of a pack would bring the whole pack along, so every tool gets files of its own size
  // The ESP8266 gets no line numbers by itself. They change nothing in the program.
  if (name.endsWith('cc1plus') && !argv.some(a => a.startsWith('-g'))) argv = [...argv, '-g']
  // Files in C: what C allows and C++ does not is no mistake there
  if (name.endsWith('cc1plus') && argv.some(a => /\.c\.cpp$/.test(a))) argv = [...argv, '-fpermissive', '-w']
  const own = new Map(), sets = Array.isArray(opts.files) ? opts.files : [opts.files]
  for (const set of sets) for (const [path, d] of set) own.set(path, d.slice())
  const w = helper('tool.js')
  try {
    const r = await ask(w, { tool: { name, module, js }, argv, opts: { ...opts, files: own } }, [...own.values()].map(d => d.buffer))
    if (gaveUp(r)) { console.error(name, r.output.slice(-500)); throw new Error(NO_MEMORY) } return r
  } finally { w.terminate() }
}

/** For the simulated ESP32 and ESP8266: which line each part of the program came from */
const mapOf = (files, code, board) => { const elf = [...files].find(([name]) => name.endsWith('/firmware.elf'))?.[1]; return elf && chipMap(elf, code.split('\n').length, board === 'nodemcu' ? CALLS_8266 : CALLS) }

// Built libraries stay in the browser. A long list of them starts again.
const BUILT = 'arduino-wasm-objects-v1', MOST_BUILT = 600
void globalThis.caches?.open(BUILT).then(c => c.keys()).then(k => k.length > MOST_BUILT && caches.delete(BUILT)).catch(() => {})
/** The newer boards have a list of files each */
const LISTS = { 'esp32-s3': 'list-esp32s3.pack', 'esp32-c3': 'list-esp32c3.pack' }
let got = 0; const open = new Map(), opened = board => { const name = LISTS[board] ?? 'list.pack'; if (!open.has(name)) open.set(name, openPack(new URL('./', import.meta.url).href, name, n => { got += n; postMessage({ got }) })); return open.get(name) }
onmessage = async ({ data: { board, code, libs = [] } }) => {
  try {
    const r = await (await opened(board))(board, code, libs), app = [...r.files].sort((a, b) => b.data.length - a.data.length)[0]
    // Trouble without a line of code and without a word from the tools is trouble of the check itself, such as a lost connection
    const ours = !r.ok && !r.log && !r.missingHeaders?.length
    postMessage(ours ? { failed: r.errors[0]?.message ?? 'no answer' } : { ok: r.ok, map: r.ok ? mapOf(r.intermediates, code, board) : undefined, log: [r.log, ...r.errors.filter(e => !e.file).map(e => e.message)].join('\n'), size: r.size, missing: r.missingHeaders?.map(h => ({ header: h.header, line: h.line })), app: app?.data })
  } catch (e) { postMessage({ failed: e instanceof RangeError ? NO_MEMORY : String(e?.message ?? e) }) }
}
