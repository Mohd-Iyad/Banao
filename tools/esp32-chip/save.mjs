// node tools/esp32-chip/save.mjs: after changing the chip in the working folder of esp32sim, copies the changes here
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { HERE } from '../esp/common.mjs'
import { OURS } from './files.mjs'
const here = import.meta.dirname, sim = join(HERE, 'esp32sim')
const patch = execFileSync('git', ['-c', 'core.autocrlf=true', 'diff', '--no-color', '--no-ext-diff', '--', '.', ':!banao', ':!banao-new', ':!banao-net'], { cwd: sim, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
writeFileSync(join(here, 'esp32sim.patch'), patch)
for (const [from, to, files] of OURS) for (const f of files) { mkdirSync(join(here, to, 'src'), { recursive: true }); copyFileSync(join(sim, from, f), join(here, to, f)) }
console.log(patch.split('\n').filter(l => l.startsWith('diff ')).length, 'changed files of esp32sim, and the part for Banao')
