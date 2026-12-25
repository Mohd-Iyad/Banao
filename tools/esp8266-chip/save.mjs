// node tools/esp8266-chip/save.mjs: after changing the chip in the working folder of esp8266-emulator, copies the changes here
import { execFileSync } from 'node:child_process'
import { copyFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { HERE } from '../esp/common.mjs'
const here = import.meta.dirname, emu = join(HERE, '../esp8266/emu')
writeFileSync(join(here, 'emulator.patch'), execFileSync('git', ['diff', '--no-color', '--no-ext-diff'], { cwd: emu, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }))
copyFileSync(join(emu, 'src/banao.c'), join(here, 'banao.c')); console.log('saved')
