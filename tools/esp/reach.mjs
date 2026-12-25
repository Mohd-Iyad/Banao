// Pieces that match NO_FILES stay in the link list when anything outside them needs them
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { NO_FILES } from './manifest.mjs'
const NM = join(homedir(), 'AppData/Local/Arduino15/packages/esp32/tools/esp-x32/2507/bin/xtensa-esp32-elf-nm.exe')
export function trim(lazy, m, read) {
  const names = lazy.strings, dir = mkdtempSync(join(tmpdir(), 'nm-')), needed = new Set([...lazy.roots, ...lazy.wraps])
  const objects = [...m.libraries.flatMap(l => [...l.objects ?? [], ...l.archive ? [l.archive] : []])].filter(r => /\.(o|a)$/.test(r.file))
  objects.forEach((o, i) => writeFileSync(join(dir, `${i}.bin`), read(o.file)))
  let seen = 0; for (const f of readdirSync(dir)) try { for (const line of execFileSync(NM, ['-u', '-P', join(dir, f)], { maxBuffer: 1e9, stdio: ['ignore', 'pipe', 'ignore'] }).toString().split('\n')) { const s = line.split(' ')[0]; if (s) { needed.add(s); seen++ } } } catch { console.log('nm cannot read', objects[+f.split('.')[0]].file, objects[+f.split('.')[0]].path ?? '') }
  rmSync(dir, { recursive: true })
  const maybe = [], defined = new Set(); for (const a of lazy.archives) for (const x of a.members) if (NO_FILES.test(a.path)) maybe.push(x); else { for (const s of x.u ?? []) needed.add(names[s]); for (const s of x.d ?? []) defined.add(names[s]) }
  const keep = new Set(); for (let more = true; more;) { more = false; for (const x of maybe) if (!keep.has(x) && x.d?.some(s => needed.has(names[s]) && !defined.has(names[s]))) { keep.add(x); more = true; for (const s of x.d ?? []) defined.add(names[s]); for (const s of x.u ?? []) needed.add(names[s]) } }
  const cut = maybe.length - keep.size; for (const a of lazy.archives) if (NO_FILES.test(a.path)) { a.members = a.members.filter(x => keep.has(x)); if (a.members.length) console.log('  stays:', a.path.split('/').at(-1), a.members.map(x => x.n).join(' ').slice(0, 200)) }
  console.log('objects read', objects.length, 'symbols needed', seen, 'kept', keep.size, 'cut', cut); return cut
}
