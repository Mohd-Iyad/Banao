import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { PARTS } from '../../src/parts'
import { fileOf } from '../../src/view3d/models'
import { LOOKS, type Puppet } from '../../src/view3d/looks'

interface Node { name: string; mesh?: number; children?: number[]; translation?: number[]; extras?: { part: string; contract: number; deck?: number } }
interface Gltf { nodes: Node[]; meshes: { primitives: { indices: number }[] }[]; accessors: { count: number }[]; buffers: { uri?: string }[]; images?: unknown[]; textures?: unknown[]; asset: { copyright: string } }
const file = (type: string) => `public/models/${fileOf(type)}.glb`
const read = (type: string) => { const b = readFileSync(file(type)); return { bytes: b.length, text: b.toString('latin1'), json: JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8')) as Gltf } }
const pieces = (g: Gltf) => new Set(g.nodes.map(n => n.name).filter(n => n.startsWith('state_')))

const BOARD = { triangles: 6000, kb: 80 }, MODULE = { triangles: 2500, kb: 40 }, SMALL = { triangles: 800, kb: 15 }
/** 86 sockets, each with its own name: that is 2.7 times the Uno */
const MEGA = { triangles: 7000, kb: 80 }
/** Nearly all of it is the list of its 17 buttons, each a piece that can go down */
const REMOTE = { triangles: 2500, kb: 50 }
/** 830 holes: twice the small breadboard */
const LONG = { triangles: 3500, kb: 40 }
const MODULES = ['switches8', 'breadboard', 'ldr', 'ir', 'hcsr04', 'dht11', 'servo', 'motor', 'battery9v', 'supply', 'siggen', 'wordgen', 'relay', 'lcd1602', 'oled', 'pir', 'soil', 'gas', 'l298n', 'keypad', 'remote', 'lcd16', 'neopixel', 'matrix', 'stepper', 'bluetooth', 'joystick', 'fourdigit', 'rtc', 'rfid', 'tilt', 'sdcard', 'encoder', 'dht22', 'touch', 'sound', 'speaker', 'flame', 'rain', 'ds18b20', 'bme280', 'lightmeter', 'currentmeter', 'thermistor', 'magnet', 'pulse', 'water', 'vibration', 'gps', 'loadcell', 'slidepot', 'dip', 'lcd2004', 'neoring', 'nema', 'a4988', 'pca9685', 'ads1115', 'nokia']
/** What must be able to move or glow */
const MOVING: Record<string, string[]> = {
  uno: ['ON', 'L', 'TX', 'RX'], led: ['lens'], rgbled: ['lens'], button: ['cap'], potentiometer: ['knob'], servo: ['horn'], motor: ['shaft'], relay: ['arm', 'on'], supply: ['display', 'output', 'limiting'], siggen: ['display', 'output', 'cut'], wordgen: ['display', 'd0', 'd7', 'clk'],
  resistor: ['band1', 'band2', 'band3', 'band4'], buzzer: ['sound'], speaker: ['sound'], ldr: ['on'], ir: ['on'],
  nano: ['ON', 'L', 'TX', 'RX'], mega: ['ON', 'L', 'TX', 'RX'], esp32: ['ON', 'L'], esp8266: ['ON', 'L'], esp32s3: ['ON', 'L'], esp32c3: ['ON', 'L'], lcd1602: ['screen', 'display'], oled: ['display'], sevenseg: ['display'], switch: ['knob'], pir: ['move'], soil: ['soil', 'wet'], gas: ['gas', 'on'], l298n: ['on'],
  keypad: ['k1', 'kD'], remote: ['k0', 'send', 'eye'], lcd16: ['screen', 'display'], neopixel: ['p0', 'p7'], matrix: ['display'], stepper: ['shaft', 'c1', 'c4'], bluetooth: ['display', 'on', 'air', 'kF'],
  hilo: ['knob', 'on'], clock: ['display', 'on', 'slot', 'knob'], switches8: ['display'], ledbar: ['display'], hc74: ['display'], cd4017: ['display'],
  joystick: ['stick'], fourdigit: ['display'], rtc: ['on'], rfid: ['card', 'tag', 'on'], sdcard: ['card', 'display'], tilt: ['arrow'], encoder: ['knob'], touch: ['touch', 'on'], sound: ['loud', 'on'], flame: ['fire', 'on'], rain: ['drop0', 'drop7', 'on'],
  magnet: ['magnet', 'on'], pulse: ['heart', 'finger'], water: ['w0', 'w4'], vibration: ['shake', 'on'], force: ['press'], gps: ['on'], loadcell: ['plate', 'weight'], slidepot: ['knob'], dip: ['s1', 's8'], lcd2004: ['screen', 'display'], neoring: ['p0', 'p15'],
  nema: ['shaft'], pca9685: ['on'], nokia: ['screen', 'display'],
}

describe.each(Object.values(PARTS).map(d => [d.type, d] as const))('%s model', (type, def) => {
  it('exists, is small enough and stands alone', () => {
    expect(existsSync(file(type))).toBe(true)
    const { bytes, text, json } = read(type), limit = type === 'mega' ? MEGA : ['uno', 'nano', 'esp32', 'esp8266', 'esp32s3', 'esp32c3'].includes(type) ? BOARD : type === 'remote' ? REMOTE : type === 'breadboard63' ? LONG : MODULES.includes(type) ? MODULE : SMALL
    expect(json.meshes.reduce((n, m) => n + json.accessors[m.primitives[0].indices].count / 3, 0)).toBeLessThanOrEqual(limit.triangles)
    expect(bytes / 1024).toBeLessThanOrEqual(limit.kb)
    expect(json.buffers.some(b => b.uri)).toBe(false); expect(json.images ?? json.textures).toBeUndefined(); expect(text).not.toMatch(/https?:|file:|arduino/i)
    expect(json.nodes[0].extras).toMatchObject({ part: fileOf(type), contract: 1 }); expect(json.asset.copyright).toMatch(/Banao.*GPL-3.0/)
  })
  it('has every pin where the drawing has it', () => {
    const at = new Map(read(type).json.nodes.filter(n => n.name.startsWith('pin_')).map(n => [n.name.slice(4), n.translation!]))
    // A shared body takes the places from the part
    if (read(type).json.nodes[0].extras!.deck !== undefined) { expect(at.size).toBe(0); return }
    expect(at.size).toBe(def.pins.length)
    for (const p of def.pins) { const q = at.get(p.id)!; expect(Math.hypot(q[0] / .00254 - p.at[0], q[2] / .00254 - p.at[1]), p.id).toBeLessThan(.05) }
  })
  it('has the pieces that move or glow', () => {
    const have = pieces(read(type).json), asked = new Set<string>(), ask = (n: number[] | string) => { if (typeof n === 'string') asked.add(n) }
    for (const n of MOVING[type] ?? []) expect(have).toContain('state_' + n)
    const puppet: Puppet = { turn: ask, sink: ask, slide: ask, show: ask, tint: ask, light: ask, glow: ask, strokes: () => ask('state_display') }
    for (const on of [0, 1]) LOOKS[type]?.(puppet, Object.fromEntries(def.stateKeys.map(k => [k, k === 'broken' ? 0 : on])), Object.fromEntries(def.props.map(p => [p.id, p.default])))
    for (const n of asked) expect(have).toContain(n)
  })
})
it('has no model without a part', () => { for (const f of readdirSync('public/models')) expect(Object.keys(PARTS).map(fileOf)).toContain(f.replace('.glb', '')) })
