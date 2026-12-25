// node tools/esp32-chip/build.mjs: makes public/esp/chip/v1/chip.pack again. README.md says what it needs.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { delimiter, join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { HERE } from '../esp/common.mjs'
import { OURS } from './files.mjs'
const here = import.meta.dirname, sim = join(HERE, 'esp32sim'), COMMIT = '8c40715c6dab566327b8f96c13f387eb8a11d57c'
const run = (program, args, cwd = sim, env = process.env) => execFileSync(program, args, { cwd, env, stdio: 'inherit' })

if (!existsSync(sim)) {
  mkdirSync(HERE, { recursive: true }); run('git', ['clone', '-c', 'core.autocrlf=false', 'https://github.com/mikroverk/esp32sim', sim], HERE); run('git', ['checkout', '--detach', COMMIT])
  run('git', ['apply', join(here, 'esp32sim.patch')])
  for (const [to, from, files] of OURS) for (const f of files) { mkdirSync(join(sim, to, 'src'), { recursive: true }); copyFileSync(join(here, from, f), join(sim, to, f)) }
}
// A Rust that lies beside the other tools, or else the one of this computer
const rust = join(HERE, '../rust'), own = existsSync(join(rust, 'cargo/bin'))
const env = { ...process.env, CARGO_PROFILE_RELEASE_DEBUG: '0', ...(own && { RUSTUP_HOME: join(rust, 'rustup'), CARGO_HOME: join(rust, 'cargo'), PATH: join(rust, 'cargo/bin') + delimiter + process.env.PATH }) }
run(own ? join(rust, 'cargo/bin/cargo') : 'cargo', ['build', '--release', '--locked', '--target', 'wasm32-unknown-unknown', '--target-dir', 'target/banao', '-p', 'banao-esp32', '-p', 'banao-net'], sim, env)

/** What a real board has in it before a program. It never changes, so it comes from the pack that is there. */
const PARTS = { 'rom.elf': '920b70635440517866aab2230964a570d2cf2b676658d93c52fbac108c1cca31', 'bootloader.bin': '83e9239d016f18e0b90fb0cac8cbe91cd506fb14852e1b618bc2844579c2a993', 'partitions.bin': '148b959cbff1c38aa8e1d5c0ba9d612c54997b945e56a63f41223eef650653a1', 'boot_app0.bin': 'f94c5d786a7a8fab06ac5d10e33bf37711a6697636dc037559ea19cc410a17f0' }
const old = gunzipSync(readFileSync(join(here, '../../public/esp/chip/v1/chip.pack'))), dir = join(HERE, 'chip-parts'); mkdirSync(dir, { recursive: true })
let at = 20 + old.readUInt32LE(0)
Object.entries(PARTS).forEach(([name, sum], i) => {
  const part = old.subarray(at, at += old.readUInt32LE((i + 1) * 4)); if (createHash('sha256').update(part).digest('hex') !== sum) throw new Error(`${name} in chip.pack is not the right one`)
  writeFileSync(join(dir, name), part)
})
run(process.execPath, [join(here, 'pack.mjs'), join(sim, 'target/banao/wasm32-unknown-unknown/release/banao_esp32.wasm'), ...Object.keys(PARTS).map(n => join(dir, n))])
