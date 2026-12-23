// Compiles sketches ahead of time into public/programs, so unedited lesson code runs before the compiler arrives.
// Run with: node tools/precompile.ts
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build, buildRaw, type Toolchain } from '../src/compiler/build.ts'
import { programKey } from '../src/compiler/key.ts'
import { pack } from '../src/compiler/ready.ts'

const root = new URL('../public/', import.meta.url), programs = new URL('programs/', root)
let tools: Promise<Toolchain> | null = null

/** The browser compiler, in Node. Its files check for a browser worker and use fetch, so give them both. */
export const nodeTools = () => tools ??= (async () => {
  const g = globalThis as Record<string, unknown>, web = globalThis.fetch
  Object.assign(process, { type: 'renderer' }); g.WorkerGlobalScope ??= class {}; g.self ??= globalThis; g.location ??= { href: root.href }
  globalThis.fetch = async (input, init) => {
    const url = new URL(String(input)); if (url.protocol !== 'file:') return web(input, init)
    try { return new Response(new Uint8Array(await readFile(url)), { headers: { 'Content-Type': url.pathname.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream' } }) } catch { return new Response('', { status: 404 }) }
  }
  return await import(/* @vite-ignore */ new URL('compiler/v1/compiler.js', root).href) as Toolchain
})()
export const rawCompile = async (code: string) => buildRaw(await nodeTools(), code)
export const nodeCompile = async (code: string) => build(await nodeTools(), code)

export interface Sketch { name: string; code: string }
/** Compile all of these, write one file each and an index, and remove files no longer needed. Fails if a sketch has a mistake. */
export async function precompile(sketches: Sketch[], out: URL = programs) {
  const files = new Map<string, string>(), failed: string[] = []
  for (const { name, code } of sketches) {
    const key = programKey(code); if (files.has(key)) continue
    const r = await nodeCompile(code)
    if (r.ok) files.set(key, JSON.stringify(pack(name, r.program)))
    else failed.push(`${name}: ${r.problems.map(p => `${p.title} ${p.help}`).join(' | ')}`)
  }
  if (failed.length) throw new Error(`These sketches do not compile:\n${failed.join('\n')}`)
  mkdirSync(out, { recursive: true })
  for (const f of readdirSync(out)) if (f.endsWith('.json') && f !== 'index.json' && !files.has(f.slice(0, -5))) rmSync(new URL(f, out))
  for (const [key, text] of files) writeFileSync(new URL(`${key}.json`, out), text)
  writeFileSync(new URL('index.json', out), JSON.stringify([...files.keys()].sort()))
  return [...files.keys()]
}

/** Until the lessons are written */
const SKETCHES: Sketch[] = [
  { name: 'Blink', code: 'void setup() {\n  pinMode(LED_BUILTIN, OUTPUT);\n}\n\nvoid loop() {\n  digitalWrite(LED_BUILTIN, HIGH);\n  delay(1000);\n  digitalWrite(LED_BUILTIN, LOW);\n  delay(1000);\n}\n' },
]

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const keys = await precompile(SKETCHES)
  console.log(`${keys.length} programs written to ${fileURLToPath(programs)}`)
}
