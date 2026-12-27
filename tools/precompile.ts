// Compiles sketches ahead of time into public/programs, so unedited code of lessons and examples runs before the compiler arrives.
// Run with: node tools/precompile.ts
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { registerHooks } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'
import type { BoardType } from '../src/compiler/boards.ts'
import { build, buildRaw, type Toolchain } from '../src/compiler/build.ts'
import { programKey } from '../src/compiler/key.ts'
import { pack } from '../src/compiler/ready.ts'
import type { Library } from '../src/libraries/library.ts'
import type { Example } from '../src/extras/examples.ts'
import type { Lesson } from '../src/lessons/types.ts'
import type { Project } from '../src/model/types.ts'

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
export const nodeCompile = async (code: string, board: BoardType = 'uno', libs: Library[] = []) => build(await nodeTools(), code, board, undefined, libs)

export interface Sketch { name: string; code: string }
/** Compile all of these, write one file each and an index, and remove files no longer needed. If some have a mistake, the others are still written, then it fails with the list. */
export async function precompile(sketches: Sketch[], out: URL = programs) {
  const files = new Map<string, string>(), failed: string[] = []
  for (const { name, code } of sketches) {
    const key = programKey(code); if (files.has(key)) continue
    const r = await nodeCompile(code)
    if (r.ok) files.set(key, JSON.stringify(pack(name, r.program)))
    else failed.push(`${name}: ${r.problems.map(p => `${p.title} ${p.help}`).join(' | ')}`)
  }
  mkdirSync(out, { recursive: true })
  for (const f of readdirSync(out)) if (f.endsWith('.json') && f !== 'index.json' && !files.has(f.slice(0, -5))) rmSync(new URL(f, out))
  for (const [key, text] of files) writeFileSync(new URL(`${key}.json`, out), text)
  writeFileSync(new URL('index.json', out), JSON.stringify([...files.keys()].sort()))
  if (failed.length) throw new Error(`These sketches do not compile:\n${failed.join('\n')}`)
  return [...files.keys()]
}

/** Every sketch for the Uno that the lessons can show or expect. Only those are made ready: the page compiles code for the ESP boards itself. `mayFail`: a Fix step may hold a typing mistake on purpose. */
export function lessonSketches(lessons: Lesson[]): (Sketch & { mayFail?: boolean })[] {
  return lessons.filter(l => !isEspLesson(l)).flatMap(l => {
    const out: (Sketch & { mayFail?: boolean })[] = [], add = (what: string, code?: string, mayFail = false) => { if (code?.trim()) out.push({ name: `${l.id} ${what}`, code, ...(mayFail && { mayFail }) }) }
    const both = (what: string, x: { project?: Project; code?: string }, mayFail = false) => { add(what, x.project?.code[0]?.text, mayFail); add(what, x.code, mayFail) }
    both('start', { project: l.start })
    for (const s of l.steps) {
      if (s.kind === 'fix') { both('broken', s.broken, true); both('repaired', s.answer) }
      else if (s.kind === 'change') for (const e of s.edits) add('changed', e.answer)
      else if (s.kind === 'challenge') both('answer', s.answer)
    }
    return out
  })
}
/** The examples on an Uno, for the same reason */
export const exampleSketches = (examples: Example[]): Sketch[] => examples.filter(e => e.project.parts.some(p => p.type === 'uno')).flatMap(e => e.project.code.map(f => ({ name: `example ${e.id}`, code: f.text })))
/** The board is always the first part of a lesson */
export const isEspLesson = (l: Lesson) => l.start.parts[0]?.type !== 'uno'
/** Lesson files import each other without ".ts", as Vite allows and Node does not */
export async function readLessons() {
  registerHooks({ resolve: (name, context, next) => { try { return next(name, context) } catch (e) { if (!name.startsWith('.')) throw e; try { return next(`${name}.ts`, context) } catch { return next(`${name}/index.ts`, context) } } } })
  return (await import(new URL('../src/lessons/data/index.ts', import.meta.url).href) as { LESSONS: Lesson[] }).LESSONS
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const good: Sketch[] = [], left: string[] = []
  for (const s of lessonSketches(await readLessons())) if (!s.mayFail || (await nodeCompile(s.code)).ok) good.push(s); else left.push(s.name)
  if (left.length) console.log(`Not made ready, because they have a mistake on purpose: ${left.join(', ')}`)
  good.push(...exampleSketches((await import(new URL('../src/extras/examples.ts', import.meta.url).href) as { EXAMPLES: Example[] }).EXAMPLES))
  const keys = await precompile(good)
  console.log(`${keys.length} programs from ${good.length} sketches written to ${fileURLToPath(programs)}`)
}
