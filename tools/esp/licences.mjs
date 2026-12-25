// The licence texts of everything in public/esp, taken from the files themselves: node licences.mjs <out>
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { HERE, json, plain, walk } from './common.mjs'
import { manifest } from './manifest.mjs'
const out = process.argv[2], LIBRARIES = JSON.parse(readFileSync(join(import.meta.dirname, 'libraries.json'))), parts = []
const add = (name, from, text) => parts.push(`${'='.repeat(78)}\n${name}\n${from}\n${'='.repeat(78)}\n\n${text.replace(/\r/g, '').trim()}\n`)
const SAYS = /copyright|licen[sc]e|written by/i
/** The notes at the top of a file, where many libraries say who made them */
const top = text => { const lines = text.replace(/\r/g, '').split('\n'), end = lines.findIndex(l => /^\s*#\s*(ifndef|pragma|include|define|if)\b/.test(l)); const first = lines.slice(0, end < 0 ? 60 : end).join('\n').trim(); return SAYS.test(first) ? first : text.match(/\/\*[\s\S]*?\*\//g)?.find(c => SAYS.test(c)) ?? '' }
const { components } = json('licenses.json')
const inReadme = (dir, files) => { const f = files.find(f => /^[^/]+\/readme\.\w+$/i.test(f)), t = f ? readFileSync(join(dir, f), 'utf8') : ''; return /^[=#]+ *licen[sc]e[\s\S]*/im.exec(t)?.[0] ?? '' }
/** OneWire says it only in its code */
const inCode = (dir, files, l) => { const f = files.find(f => new RegExp(`/${l.folder}\\.cpp$`).test(f)); return f ? top(readFileSync(join(dir, f), 'latin1')) : '' }
add('What is in these files', 'As arduino-wasm lists it', components.filter(c => !/avr|riscv/i.test(c.component)).map(c => `- ${c.component}${c.version ? ` ${c.version}` : ''}: ${c.license.replace('see library (BSD/MIT)', 'see below')}${c.source ? `\n  ${c.source}` : ''}`).join('\n'))
add('arduino-wasm', 'https://github.com/hfg-protolab/arduino-wasm', readFileSync(join(HERE, 'aw/LICENSE'), 'utf8'))
add('Brotli', 'https://github.com/google/brotli', readFileSync(join(HERE, 'brotli/LICENSE'), 'utf8'))
for (const l of LIBRARIES) {
  const dir = join(HERE, 'libraries', l.folder), files = walk(dir).map(f => relative(dir, f).replaceAll('\\', '/')).sort((a, b) => a.split('/').length - b.split('/').length), licence = files.find(f => /^[^/]+\/(un)?licen[sc]e(\.\w+)?$/i.test(f)), header = files.find(f => new RegExp(`/${l.header ?? l.folder}\\.h$`).test(f) && !/example/i.test(f))
  add(`${l.folder} ${l.version}`, l.url, [licence && readFileSync(join(dir, licence), 'utf8'), header && (!licence || l.folder === 'AccelStepper') && top(readFileSync(join(dir, header), 'latin1'))].filter(Boolean).join('\n\n') || inReadme(dir, files) || inCode(dir, files, l) || 'No licence was found')
}
// The libraries that came with arduino-wasm say it in their header files
const seen = new Set()
for (const b of ['esp32dev', 'nodemcu']) {
  const { m, index, read } = manifest(b), text = new Map(index.files.map(([d, p, h]) => [`${index.dirs[d]}/${p}`, () => read(`files/${h}.h`)]))
  for (const r of m.headers) { const x = plain(r.file), n = x.readUInt32LE(4); let at = 8 + n; for (const e of JSON.parse(x.subarray(8, 8 + n))) { const from = at; at += e.n; text.set(e.p, () => x.subarray(from, from + e.n)) } }
  for (const l of m.libraries) {
    if (seen.has(l.name) || l.includeDirs[0].includes('/banao/') || LIBRARIES.some(x => x.folder.replace(/_/g, ' ') === l.name || x.folder === l.name)) continue
    for (const h of l.headers) { const t = l.includeDirs.map(d => text.get(`${d}/${h}`)).find(Boolean), says = t && top(t().toString('latin1')); if (says) { seen.add(l.name); add(l.name, `The top of ${h}`, says); break } }
    if (!seen.has(l.name)) console.log('says nothing itself, so the licence of its board counts:', l.name)
  }
}
add('Apache License 2.0', 'For ESP-IDF and the libraries that name it', readFileSync(join(import.meta.dirname, '../../node_modules/blockly/LICENSE'), 'utf8'))
writeFileSync(join(out, 'LICENCES.txt'), parts.join('\n'), 'utf8')
console.log('licences of', parts.length, 'things;', parts.filter(p => p.includes('No licence was found')).length, 'without')
