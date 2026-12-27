// After a build: is every shipped file and code package on the list of credits, and is nothing too heavy? Any "no" stops the build.
// Works from the finished files alone, so it runs the same on every computer, without git and without a browser.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { gzipSync } from 'node:zlib'
import type { Plugin } from 'vite'
import { ALL, type Credit, LARGER, MODELS, type Size } from '../src/app/credits.ts'

/** design.md, section 3. Megabytes are 1,000,000 bytes after gzip, which every web server can do. */
export const LIMITS = { first: 5e6, compiler: 6.5e6, advanced: 1e6, /** Lies on the server: the compiler of the real boards and the simulated ESP32. One check downloads a small part of it */ esp: 40e6, /** The same for the ESP32-S3 and ESP32-C3. Nobody else downloads it */ newer: 60e6 }
/** Model files are packed already, so this is their own size */
export const MODEL_LIMITS: Record<Size, number> = { small: 15 * 1024, module: 40 * 1024, board: 80 * 1024 }

export interface File { path: string; bytes: number; packed: number }
interface Chunk { facadeModuleId: string | null; imports: string[]; dynamicImports: string[]; viteMetadata?: { importedCss: Set<string> } }
export interface Row { name: string; packed: number; limit?: number; files: File[] }

const MEDIA = /\.(svg|png|jpe?g|gif|webp|avif|ico|bmp|glb|gltf|bin|obj|stl|mp3|ogg|wav|m4a|aac|flac|webm|mp4|woff2?|ttf|otf|eot)$/i
/** Banao's own code, which is GPL-3.0 as a whole. The packages in it are checked one by one. */
const OWN = /^(index\.html|certificate\.html|phone\.html|sw\.js|assets\/[^/]+\.(js|css))$/
/** The name before the build added its fingerprint */
const plain = (path: string) => path.replace(/^(assets\/.+)-[\w-]{8}(\.\w+)$/, '$1$2')
const fits = (rule: string, path: string) => rule === path || rule.includes('*') && !MEDIA.test(path) && new RegExp(`^${rule.split('*').map(s => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*')}$`).test(path)

/** Shipped files that nobody is named for */
export function unlisted(paths: string[], credits: Credit[] = ALL, models: Record<string, unknown> = MODELS): string[] {
  const rules = credits.flatMap(c => c.files ?? [])
  return paths.filter(p => { const model = /^models\/(.+)\.glb$/.exec(p); return !OWN.test(p) && !(model ? Object.hasOwn(models, model[1]) : rules.some(r => fits(r, plain(p)))) })
}

/** The code package a module belongs to. Three.js carries a copy of the unpacker of meshoptimizer. */
export function packageOf(id: string): string | null {
  const path = id.replaceAll('\\', '/').replace(/\?.*$/, '')
  const vendor = /\/src\/(?:.*\/)?vendor\/([^/]+?)(?:\.LICENSE)?\.\w+$/.exec(path); if (vendor) return `vendor/${vendor[1]}`
  if (path.includes('/three/examples/jsm/libs/')) { const lib = path.split('/').at(-1)!; return lib.startsWith('meshopt_') ? 'meshoptimizer' : `three/examples/jsm/libs/${lib}` }
  return /.*\/node_modules\/((?:@[^/]+\/)?[^/]+)/.exec(path)?.[1] ?? null
}
/** Packages whose licence file is the bare Apache text without a name in it, and the notice from the top of their source files. Each one was read by hand. */
const NOTICES: Record<string, string> = { blockly: 'Copyright 2012 Google LLC' }
/** What is wrong with the credits of the shipped packages. `page` is the text of the built Credits page. */
export function packageFaults(packages: Iterable<string>, page: string, licenceOf: (name: string) => string, credits: Credit[] = ALL): string[] {
  const known = new Set(credits.flatMap(c => c.packages ?? []))
  return [...packages].sort().flatMap(p => {
    if (!known.has(p)) return [`The package ${p} is shipped, but it is not in src/app/credits.ts. Add it to \`packages\` of an entry there, and its licence text in src/app/Credits.tsx.`]
    const notice = NOTICES[p] ?? licenceOf(p).split(/\r?\n/).find(l => /copyright\s*(\(c\)|©|\d)/i.test(l))?.trim()
    return !notice ? [`The package ${p} has no copyright line in its licence file. Look at it by hand.`] : page.includes(notice) ? [] : [`The licence of ${p} ("${notice}") is not on the Credits page. Add it in src/app/Credits.tsx.`]
  })
}

/** Everything a set of chunks needs before it can run */
function needs(chunks: Record<string, Chunk>, from: string[]): Set<string> {
  const out = new Set<string>(), todo = [...from]
  for (let n; (n = todo.pop());) { if (out.has(n)) continue; out.add(n); const c = chunks[n]; if (c) { todo.push(...c.imports); c.viteMetadata?.importedCss.forEach(f => out.add(f)) } }
  return out
}
/** Files that only Advanced mode asks for: what the instruments bar loads later, without what the bar itself needs */
export function advancedFiles(chunks: Record<string, Chunk>): string[] {
  const bar = Object.keys(chunks).find(n => chunks[n].facadeModuleId?.replaceAll('\\', '/').endsWith('/src/instruments/InstrumentsBar.tsx'))
  if (!bar || !chunks[bar].dynamicImports.length) return []
  const start = needs(chunks, [bar, ...Object.keys(chunks).filter(n => chunks[n].dynamicImports.includes(bar))])
  return [...needs(chunks, chunks[bar].dynamicImports)].filter(n => !start.has(n))
}

const NEWER = /esp32(s3|c3)/
/** `first`: what sw.js stores at the first visit, the page itself included */
export function weigh(files: File[], first: string[], later: string[], advanced: string[]): Row[] {
  const of = (name: string, test: (p: string) => boolean, limit?: number): Row => { const f = files.filter(x => test(x.path)); return { name, files: f, packed: f.reduce((n, x) => n + x.packed, 0), limit } }
  return [
    of('First visit', p => first.includes(p) || p === 'sw.js', LIMITS.first),
    of('  models of lesson parts, in it', p => first.includes(p) && p.startsWith('models/')),
    of('  Advanced extras, in it', p => advanced.includes(p), LIMITS.advanced),
    of('Compiler', p => p.startsWith('compiler/'), LIMITS.compiler),
    of('Real ESP check and chip, on demand', p => p.startsWith('esp/') && !NEWER.test(p), LIMITS.esp),
    of('The same for the S3 and C3', p => p.startsWith('esp/') && NEWER.test(p), LIMITS.newer),
    of('Models of other parts, later', p => later.includes(p)),
    of('Lesson programs, later', p => p.startsWith('programs/')),
  ]
}
const kb = (n: number) => `${(n / 1024).toFixed(1)} KB`, mb = (n: number) => `${(n / 1e6).toFixed(2)} MB`
export const table = (rows: Row[]) => rows.map(r => `${r.name.padEnd(34)}${mb(r.packed).padStart(9)}${r.limit ? ` of ${mb(r.limit)}` : ''}`).join('\n')

export function tooHeavy(files: File[], rows: Row[], models: Record<string, [Size, string]> = MODELS, larger = LARGER): string[] {
  const out = rows.filter(r => r.limit && r.packed > r.limit).map(r => `${r.name.trim()}: ${mb(r.packed)}, and the limit is ${mb(r.limit!)}. Largest files: ${[...r.files].sort((a, b) => b.packed - a.packed).slice(0, 3).map(f => `${f.path} (${mb(f.packed)})`).join(', ')}.`)
  for (const f of files) {
    const name = /^models\/(.+)\.glb$/.exec(f.path)?.[1] ?? '', size = models[name]?.[0], most = larger[name] ? larger[name][0] * 1024 : MODEL_LIMITS[size]
    if (size && f.bytes > most) out.push(`${f.path}: ${kb(f.bytes)}, and the limit for ${larger[name] ? 'this model' : size === 'small' ? 'a small part' : `a ${size}`} is ${kb(most)}. Its size group is in src/app/credits.ts.`)
  }
  return out
}

/** What to do about a file without a name */
export const howToAdd = (path: string) => {
  const model = /^models\/(.+)\.glb$/.exec(path)?.[1]
  return `${path} is shipped, but nobody is named for it. ` + (model ? `Add to MODELS in src/app/credits.ts:  ${model}: ['small', 'Who made it'],  (small: up to 15 KB, module: 40 KB, board: 80 KB)` : 'Add its path to `files` of an entry in src/app/credits.ts, with who made it and its licence.')
}
/** All files of a finished site, with their size after gzip */
export function filesIn(dir: string): File[] {
  return readdirSync(dir, { recursive: true, withFileTypes: true }).filter(f => f.isFile()).map(f => {
    const full = join(f.parentPath, f.name), b = readFileSync(full)
    return { path: relative(dir, full).replaceAll('\\', '/'), bytes: b.length, packed: Math.min(b.length, gzipSync(b).length) }
  }).sort((a, b) => a.path < b.path ? -1 : 1)
}

const vendorLicence = (id: string) => { const f = id.replace(/\?.*$/, '').replace(/(\.LICENSE)?\.\w+$/, '.LICENSE.txt'); return existsSync(f) ? readFileSync(f, 'utf8') : '' }
/** `page` belongs in `plugins` after offlineFiles, `worker` in `worker.plugins` */
export function checkBuild(): { page: Plugin; worker: Plugin } {
  /** Licence files that lie beside a file in a vendor folder */
  const ownLicences = new Map<string, string>()
  const packages = new Set<string>(), chunks: Record<string, Chunk> = {}; let root = '', out = ''
  const note = (bundle: Record<string, { type: string }>, keep: boolean) => {
    for (const [name, c] of Object.entries(bundle)) if (c.type === 'chunk') {
      const { modules, ...chunk } = c as unknown as Chunk & { modules: Record<string, { renderedLength: number }> }
      for (const [id, m] of Object.entries(modules)) if (m.renderedLength) { const p = packageOf(id); if (!p) continue; packages.add(p); if (p.startsWith('vendor/')) ownLicences.set(p, vendorLicence(id)) }
      if (keep) chunks[name] = chunk
    } else { const from = (c as unknown as { originalFileNames?: string[] }).originalFileNames ?? []; for (const f of from) { const p = packageOf('/' + f); if (p) packages.add(p) } }
  }
  return {
    worker: { name: 'banao-check-worker', generateBundle(_, bundle) { note(bundle, false) } },
    page: {
      name: 'banao-check-build', apply: 'build', enforce: 'post',
      configResolved(c) { root = c.root; out = resolve(c.root, c.build.outDir) },
      generateBundle(_, bundle) { note(bundle, true) },
      closeBundle: {
        order: 'post', sequential: true,
        handler() {
          if (!existsSync(join(out, 'sw.js')) || !existsSync(join(out, 'index.html'))) return // the build itself failed
          const files = filesIn(out), sw = readFileSync(join(out, 'sw.js'), 'utf8')
          const list = <T>(name: string) => JSON.parse(new RegExp(`const ${name} = (\\[.*\\])`).exec(sw)?.[1] ?? '[]') as T[]
          const later = list<string>('LATER'), first = list<[string]>('FILES').map(f => f[0]).filter(p => !/^(compiler|programs)\//.test(p) && !later.includes(p)), advanced = advancedFiles(chunks)
          const text = files.filter(f => /^assets\/Credits-.*\.js$/.test(f.path)).map(f => readFileSync(join(out, f.path), 'utf8')).join('')
          const licenceOf = (p: string) => { const own = ownLicences.get(p); if (own) return own; const dir = join(root, 'node_modules', p), f = existsSync(dir) && readdirSync(dir).find(n => /^licen[sc]e/i.test(n)); return f ? readFileSync(join(dir, f), 'utf8') : '' }
          const inside = files.filter(f => /\.(js|css|html)$/.test(f.path) && OWN.test(f.path)).filter(f => /data:(image\/(?!svg)|audio\/|font\/|model\/)[\w.+-]+;base64,[\w+/]{40}/.test(readFileSync(join(out, f.path), 'utf8')))
          const rows = weigh(files, first, later, advanced)
          console.log(`\n${table(rows)}\n${files.flatMap(f => { const n = /^models\/(.+)\.glb$/.exec(f.path)?.[1] ?? '', l = LARGER[n]; return l ? [`Larger than its group allows: ${n}, ${kb(f.bytes)}, because ${l[1]}`] : [] }).join('\n')}\n`)
          const faults = [
            ...unlisted(files.map(f => f.path)).map(howToAdd),
            ...inside.map(f => `${f.path} has a picture, sound, model or font inside it. Ship it as a file, so that it can be listed.`),
            ...packageFaults(packages, text, licenceOf), ...tooHeavy(files, rows),
            ...(first.length ? [] : ['sw.js has no list of files, so the first visit cannot be weighed.']), ...(advanced.length ? [] : ['The Advanced extras were not found, so they cannot be weighed. See advancedFiles in tools/check-build.ts.']),
          ]
          if (faults.length) throw new Error(`The build is not ready to publish:\n- ${faults.join('\n- ')}`)
        },
      },
    },
  }
}
