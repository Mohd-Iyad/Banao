// Makes public/esp/v1 again: node tools/esp/build.mjs [out]. README.md says what must be downloaded first.
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { rolldown } from 'rolldown'
import { BOARDS, HERE, NEWER } from './common.mjs'
const here = import.meta.dirname, out = resolve(process.argv[2] ?? join(here, '../../public/esp/v1')), PARTS = { esp32dev: 5, nodemcu: 3, 'esp32-s3': 5, 'esp32-c3': 5 }
/** ONLY=esp32-s3: only the packs of this board. The two older boards are always made together, because they share a list. */
const WANTED = Object.keys(BOARDS).filter(b => !process.env.ONLY || process.env.ONLY.split(',').includes(b)), OLDER = WANTED.filter(b => !NEWER.includes(b))
const alias = { 'arduino-wasm': join(HERE, 'aw/src'), brotli: join(HERE, 'brotli') }
/** The only changes to arduino-wasm: every tool, the linker too, can run in a worker of its own, a file can come without being copied,
    a header that asks for the next one with its own name (#include_next) does not get itself, what was made of added libraries stays in the
    browser, and the headers that an added library asks for are looked up before the first try, not one after each try that fails */
const CHANGES = {
  'compile.ts': [['totalSteps > 1 && opts.executor ? opts.executor : inlineExecutor', 'opts.executor ?? inlineExecutor'], ['await inlineExecutor.run(ld,', 'await (opts.executor ?? inlineExecutor).run(ld,'],
    ['new PersistentObjectCache(this.objects, opts)', 'new PersistentObjectCache(this.objects, { cacheStorage: true })'], ['"lib-v1"', '"lib-banao-1"'],
    ['        for (let i = 0; i < queue.length && i < 400; i++) {', `        const own = new Set([...regFiles.keys(), ...srcFiles.keys()].map((p) => p.slice(p.lastIndexOf("/") + 1))), asked = new Set<string>();
        const bundled = new Set([...headers.keys()].flatMap((p) => { const s = p.split("/"); return [1, 2, 3, 4].map((n) => s.slice(-n).join("/")); }));
        const texts: Array<[string | null, string]> = [];
        for (const l of usedReg) for (const [p, d] of l.build.files) if (/\\.(h|hpp|c|cc|cpp|cxx|S)$/i.test(p) && d.length < 2_000_000) texts.push([null, dec.decode(d)]);
        for (let i = 0; i < texts.length && i < 3000; i++) for (const inc of scanIncludes(texts[i]![1])) {
            if (bundled.has(inc.name) || (!texts[i]![0] && own.has(inc.name.slice(inc.name.lastIndexOf("/") + 1)))) continue;
            const id = inc.quoted ? \`\${texts[i]![0]} \${inc.name}\` : inc.name;
            if (asked.has(id)) continue;
            asked.add(id);
            const hit = await resolver.find(inc.name, texts[i]![0], inc.quoted).catch(() => null);
            if (!hit || headers.has(hit.path) || extra.files.has(hit.path)) continue;
            extra.add(hit.path, hit.data);
            const text = dec.decode(hit.data); scan(text); texts.push([hit.path, text]);
        }
        for (let i = 0; i < queue.length && i < 400; i++) {`]],
  'libbuild.ts': [['const e = byPath.get(p);', 'if (includer && p === normAbs(includer)) continue;\n            const e = byPath.get(p);']],
  'cache.ts': [['if (!res.body) {', 'if ("all" in res) { onBytes((res as any).all.length); return (res as any).all; }\n    if (!res.body) {'], ['const { res, network } = await this.open(ref.file);\n        const streaming', 'const { res, network } = await this.open(ref.file);\n        if ("program" in res) return (res as any).program;\n        const streaming']],
}
const change = (code, id) => { const c = CHANGES[/[\\/]aw[\\/]src[\\/](\w+\.ts)$/.exec(id)?.[1]]; return c ? c.reduce((s, [from, to]) => { if (!s.includes(from)) throw new Error(`arduino-wasm has changed: ${from}`); return s.replace(from, to) }, code.replaceAll('\r\n', '\n')) : null }
const plugins = [{ name: 'changes', transform: change }]
const bundle = async (input, file, platform, minify) => (await rolldown({ input, platform, plugins, resolve: { alias } })).write({ file, format: 'esm', minify })
const run = (script, ...args) => new Promise((done, fail) => spawn(process.execPath, ['--max-old-space-size=8000', join(here, script), ...args], { stdio: 'inherit', env: { ...process.env, UV_THREADPOOL_SIZE: '8' } }).on('exit', c => c ? fail(new Error(`${script} ${args.join(' ')} stopped with ${c}`)) : done()))

// ONLY_JS=1: only the scripts, when no pack changed
if (!process.env.ONLY_JS) {
  await bundle(join(here, 'whole.ts'), join(HERE, 'whole.mjs'), 'node', false)
  if (!process.env.KEEP_LIBS) await Promise.all(WANTED.map(b => run('libs.mjs', b)))
  for (const b of WANTED) { const dir = join(HERE, 'collect'); if (existsSync(dir)) for (const f of readdirSync(dir)) if (f.startsWith(`${b}-`)) rmSync(join(dir, f)) }
  // The older boards first: more than ten at a time need too much memory
  for (const some of [OLDER, WANTED.filter(b => NEWER.includes(b))]) await Promise.all(some.flatMap(b => Array.from({ length: PARTS[b] }, (_, i) => run('collect.mjs', b, String(i), String(PARTS[b])))))
  const mine = f => WANTED.some(b => f.startsWith(`${BOARDS[b]}-`) || f === `${BOARDS[b]}.pack` || f === `list-${BOARDS[b]}.pack`) || OLDER.length && f === 'list.pack'
  if (existsSync(out)) for (const f of readdirSync(out)) if (mine(f)) rmSync(join(out, f))
  if (OLDER.length) await run('pack.mjs', out)
  for (const b of WANTED) if (NEWER.includes(b)) await run('pack.mjs', out, b)
  await run('licences.mjs', out)
}
for (const name of ['worker', 'tool', 'unpack']) await bundle(join(here, `${name}.js`), join(out, `${name}.js`), 'browser', true)
writeFileSync(join(out, 'SHA256SUMS'), readdirSync(out).filter(f => /\.(pack|js)$/.test(f)).sort().map(f => `${createHash('sha256').update(readFileSync(join(out, f))).digest('hex')}  ${f}\n`).join(''))
