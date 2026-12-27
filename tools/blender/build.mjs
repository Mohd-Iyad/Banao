// Builds every 3D part: node tools/blender/build.mjs [part ...]
// 1. reads the part definitions and their 2D drawings, 2. Blender makes the shapes from those numbers, 3. packs them into public/models/*.glb
import { spawnSync } from 'node:child_process'
import { mkdirSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runnerImport } from 'vite'
import { pack } from './pack.mjs'

const here = dirname(fileURLToPath(import.meta.url)), root = join(here, '../..'), work = join(root, '.scratch/view3d/raw')
const blender = process.env.BLENDER ?? 'C:/Program Files/Blender Foundation/Blender 5.3/blender.exe'
const load = async file => (await runnerImport(join(root, 'src/parts', file), { root, logLevel: 'error' })).module

const { PARTS } = await load('index.ts'), layout = await load('uno-layout.ts'), avr = await load('avr-layout.ts'), { espLayout } = await load('esp-layout.ts'), { BARS } = await load('displays.ts'), { LCD20 } = await load('more-controls.ts'), palette = await load('palette.ts'), logo = await load('logo.ts')
const attr = (tag, name) => tag.match(new RegExp(` ${name}="([^"]*)"`))?.[1]
const defaults = def => Object.fromEntries(def.props.map(p => [p.id, p.default]))
/** The words in a 2D drawing, so the 3D model carries the same ones in the same places */
const textsOf = def => [...def.draw(defaults(def)).matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map(([tag, s]) => ({
  s, x: +attr(tag, 'x'), y: +attr(tag, 'y'), size: +attr(tag, 'font-size'), anchor: attr(tag, 'text-anchor'), fill: attr(tag, 'fill'), up: tag.includes('rotate(-90'), cls: attr(tag, 'class') ?? '',
}))
const logoShapes = [...logo.banaoLogo(0, 0, 100, '#FFF').matchAll(/<path[^>]*>/g)].map(([tag]) => ({ d: attr(tag, 'd'), move: attr(tag, 'transform') ?? '' }))

mkdirSync(work, { recursive: true }); mkdirSync(join(root, 'public/models'), { recursive: true })
const parts = Object.fromEntries(Object.values(PARTS).map(d => [d.type, { size: d.size, anchor: d.anchor, mount: d.mount, pins: d.pins.map(p => ({ id: p.id, at: p.at })), grab: d.grab ?? [], texts: textsOf(d) }]))
// A model that several parts share is made from the first of them, without the name that is printed on it
const fileOf = type => PARTS[type]?.body?.model ?? type
for (const d of Object.values(PARTS)) if (d.body) parts[d.body.model] ??= { ...parts[d.type], texts: d.body.print ? [] : parts[d.type].texts }
writeFileSync(join(work, 'layout.json'), JSON.stringify({ parts, uno: layout.UNO, nano: avr.NANO, mega: avr.MEGA, esp: Object.fromEntries(['esp32', 'esp8266', 'esp32s3', 'esp32c3'].map(t => [t, espLayout(t)])), bars: BARS, lcd20: LCD20, palette, logo: logoShapes }))
const wanted = process.argv.slice(2), types = [...new Set((wanted.length ? wanted : Object.keys(PARTS)).map(fileOf))]
const font = join(root, 'node_modules/@fontsource/atkinson-hyperlegible-next/files/atkinson-hyperlegible-next-latin-600-normal.woff')
if (!existsSync(blender)) throw new Error(`Blender not found at ${blender}. Set BLENDER to its path.`)
const run = spawnSync(blender, ['--background', '--factory-startup', '--threads', '6', '--python-exit-code', '1', '--python', join(here, 'build.py'), '--', work, font, ...types], { encoding: 'utf8' })
if (run.status !== 0) { console.error(run.stdout.slice(-3000), run.stderr.slice(-3000)); process.exit(1) }
for (const line of run.stdout.split('\n')) if (/warn|note/i.test(line)) console.log(line)
let bad = false
for (const type of types) {
  const r = await pack(join(work, type + '.json'), join(root, 'public/models', type + '.glb'))
  console.log(`${type.padEnd(14)} ${String(r.triangles).padStart(5)} triangles ${(r.bytes / 1024).toFixed(1).padStart(6)} KB  ${r.nodes.join(' ')}`)
  bad ||= !r.triangles
}
if (bad) process.exit(1)
