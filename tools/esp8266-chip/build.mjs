// node tools/esp8266-chip/build.mjs: makes public/esp/chip/v1/chip8266.pack again. README.md says what it needs.
import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { HERE } from '../esp/common.mjs'
const here = import.meta.dirname, home = join(HERE, '../esp8266'), emu = join(home, 'emu'), COMMIT = 'c4c840d59b6081c01cab56c6079fc089243c294d'
const run = (program, args, cwd = emu) => execFileSync(program, args, { cwd, stdio: 'inherit' })

if (!existsSync(emu)) {
  mkdirSync(home, { recursive: true }); run('git', ['clone', '-c', 'core.autocrlf=false', 'https://github.com/digitake/esp8266-emulator', emu], home); run('git', ['checkout', '--detach', COMMIT])
  run('git', ['apply', join(here, 'emulator.patch')]); copyFileSync(join(here, 'banao.c'), join(emu, 'src/banao.c'))
}
// A Zig that lies beside the other tools, or else the one of this computer. Its C compiler is Clang.
const own = join(HERE, '../zig/ziglang/zig.exe'), chip = join(home, 'esp8266.wasm')
const sources = ['banao', 'cpu', 'soc', 'rom', 'net', 'crypto', 'chip_profile'].map(f => `src/${f}.c`)
run(existsSync(own) ? own : 'zig', ['cc', '-target', 'wasm32-wasi', '-mexec-model=reactor', '-O3', '-s', '-mexception-handling', '-mllvm', '-wasm-enable-sjlj', '-Wno-unused-command-line-argument', ...sources, '-lsetjmp', '-o', chip])

const net = join(HERE, 'esp32sim/target/banao/wasm32-unknown-unknown/release/banao_net.wasm')
if (!existsSync(net)) throw new Error('First run node tools/esp32-chip/build.mjs: it also makes the practice Wi-Fi of this chip')
const parts = [chip, net].map(f => readFileSync(f)), sizes = Buffer.alloc(8); parts.forEach((p, i) => sizes.writeUInt32LE(p.length, i * 4))
const pack = gzipSync(Buffer.concat([sizes, ...parts]), { level: 9 }); writeFileSync(join(here, '../../public/esp/chip/v1/chip8266.pack'), pack)
console.log(parts.map(p => p.length).join(' + '), '->', pack.length)
