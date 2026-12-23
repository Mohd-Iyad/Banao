// Parts with many buttons: the keypad, and the remote control with its receiver
import type { PartDef, PinDef } from './def'
import { BLUE, COPPER, CREAM, FROST, GLOW, INK, METAL, NAVY, PLASTIC, RED, YELLOW } from './palette'
import { circ, glow, group, headerDown, path, pcb, rect, scorch, text } from './svg'
import { show, showBroken } from './live'

export interface Key { id: string; /** What is printed on it */ label: string; /** Said for a sign that has no sound */ name: string; /** Middle of the key on the drawing */ x: number; y: number }
const spoken: Record<string, string> = { '*': 'Star', '#': 'Hash', '▲': 'Up', '▼': 'Down', '◀': 'Left', '▶': 'Right' }
const key = (label: string, x: number, y: number): Key => ({ id: `k${spoken[label] ?? label}`, label, name: spoken[label] ?? label, x, y })
const controls = (keys: Key[]): PartDef['controls'] => keys.map(k => ({ id: k.id, name: k.name, short: k.label, kind: 'press' }))
const grab = (keys: Key[], r: number): PartDef['grab'] => keys.map(k => ({ control: k.id, at: [k.x / 10, k.y / 10], r }))
const pressed = (g: SVGGElement, s: Record<string, unknown>, keys: Key[]) => { for (const k of keys) show(g, `p-${k.id}`, s[k.id] ? 1 : 0) }

/** Row by row, as they are wired */
export const PAD: Key[] = [...'123A456B789C*0#D'].map((l, i) => key(l, 24 + i % 4 * 34, 24 + (i >> 2) * 34))
const wire = (way: 'R' | 'C', n: number): PinDef => ({ id: `${way}${n}`, name: `${way}${n} (${way === 'R' ? 'row' : 'column'} ${n})`, at: [(way === 'R' ? 3 : 7) + n, 20], role: 'signal',
  help: `Shared by the 4 keys of ${way === 'R' ? 'row' : 'column'} ${n}. A key joins its row to its column. Connect it to a digital pin.` })
export const keypad: PartDef = {
  type: 'keypad', name: 'Keypad (16 keys)', group: 'Inputs', words: ['keys', 'numbers', 'password', 'code', 'lock', 'matrix', '4x4', 'membrane', 'calculator'],
  help: 'Sixteen keys on only 8 wires. The Keypad library looks at one column after the other, to find the key you press.',
  size: [15, 21], anchor: [0, 0], mount: 'base',
  pins: [...[1, 2, 3, 4].map(n => wire('R', n)), ...[1, 2, 3, 4].map(n => wire('C', n))],
  props: [], controls: controls(PAD), stateKeys: [...PAD.map(k => k.id), 'broken'],
  draw: () => rect(36, 140, 82, 46, 0, COPPER[2], INK) + rect(2, 2, 146, 146, 7, NAVY[0], INK) + rect(4.5, 142.6, 141, 3.6, 1.8, NAVY[2]) + rect(8, 4, 134, 1.8, .9, NAVY[1]) + headerDown(['R1', 'R2', 'R3', 'R4', 'C1', 'C2', 'C3', 'C4'], 40, 182, 200) +
    PAD.map((k, i) => { const c = i % 4 === 3 || i > 11 && i !== 13 ? RED : BLUE; return rect(k.x - 14, k.y - 14, 28, 28, 4, c[0], INK, 1.2) + rect(k.x - 11.5, k.y + 9.6, 23, 2.6, 1.3, c[2]) + group(`p-${k.id}`, rect(k.x - 14, k.y - 14, 28, 28, 4, c[2], YELLOW[0], 2.4), 'opacity="0" pointer-events="none"') + text(k.x, k.y + 5.6, k.label, { size: 16, weight: 700 }) }).join('') + scorch(75, 75, 1.4),
  live(g, s) { pressed(g, s, PAD); showBroken(g, s) },
  grab: grab(PAD, 1.55),
}

/** The number that each button of the remote sends */
export const SENDS: Record<string, number> = { k1: 0x45, k2: 0x46, k3: 0x47, k4: 0x44, k5: 0x40, k6: 0x43, k7: 0x07, k8: 0x15, k9: 0x09, kStar: 0x16, k0: 0x19, kHash: 0x0d, kUp: 0x18, kLeft: 0x08, kOK: 0x1c, kRight: 0x5a, kDown: 0x52 }
export const BUTTONS: Key[] = [
  ...[...'123456789*0#'].map((l, i) => key(l, 82 + i % 3 * 28, 40 + Math.floor(i / 3) * 24)), key('▲', 110, 136), key('◀', 82, 160), key('OK', 110, 160), key('▶', 138, 160), key('▼', 110, 184),
]
const ARROW: Record<string, string> = { kUp: 'M0 -4.5L5 3.5H-5z', kDown: 'M0 4.5L5 -3.5H-5z', kLeft: 'M-4.5 0L3.5 -5V5z', kRight: 'M4.5 0L-3.5 -5V5z' }
export const remote: PartDef = {
  type: 'remote', name: 'Remote control', group: 'Inputs', words: ['ir', 'infrared', 'remote', 'receiver', 'tv', 'nec', 'vs1838', 'hx1838', 'wireless'],
  help: 'A small remote control, and the receiver that sees its light. Each button sends its own number. People cannot see this light.',
  size: [17, 21], anchor: [0, 0], mount: 'base',
  pins: [
    { id: 'OUT', name: 'OUT (signal)', help: 'The number of the button comes out here, as very short pulses. Connect it to a digital pin.', at: [2, 20], role: 'digital' },
    { id: 'GND', name: 'GND (ground)', help: 'Connect it to GND on the board.', at: [3, 20], role: 'ground' },
    { id: 'VCC', name: 'VCC (power)', help: 'Power for the receiver. Connect it to 5V, or to 3V3 on an ESP board.', at: [4, 20], role: 'power' },
  ],
  props: [], controls: controls(BUTTONS), stateKeys: [...BUTTONS.map(k => k.id), 'send', 'broken'],
  draw: () => pcb(8, 130, 44, 58, 4, NAVY) + rect(15, 140, 30, 26, 3, PLASTIC[0], INK) + circ(30, 153, 9.5, PLASTIC[1], INK, 1.2) + path('M24 150a7 7 0 0 1 6 -4.4', null, METAL[1], 1.6) + headerDown(['OUT', 'GND', 'VCC'], 20, 184, 200) +
    group('p-send', path('M36 100a44 44 0 0 1 18 -40M24 92a58 58 0 0 1 24 -46', null, RED[1], 3), 'opacity="0" pointer-events="none"') +
    rect(62, 8, 96, 196, 10, PLASTIC[0], INK) + rect(65, 196, 90, 4.6, 2.3, PLASTIC[2]) + rect(70, 10.4, 80, 1.9, .95, PLASTIC[1]) + rect(100, 2, 20, 8, 3, PLASTIC[2], INK, 1.2) + glow('p-light', 110, 5, 16, GLOW.red) +
    BUTTONS.map(k => { const c = k.id === 'kOK' ? RED : ARROW[k.id] ? BLUE : FROST, ink = c === FROST ? INK : CREAM; return circ(k.x, k.y, 10.6, c[0], INK, 1.2) + path(`M${k.x - 9} ${k.y + 4.4}a10 10 0 0 0 18 0a14 14 0 0 1 -18 0z`, c[2]) + group(`p-${k.id}`, circ(k.x, k.y, 10.6, null, YELLOW[0], 3), 'opacity="0" pointer-events="none"') + (ARROW[k.id] ? `<g transform="translate(${k.x} ${k.y})">${path(ARROW[k.id], CREAM)}</g>` : text(k.x, k.y + 4, k.label, { size: k.label.length > 1 ? 9.5 : 12, weight: 700, fill: ink })) }).join('') + scorch(30, 152, .9),
  live(g, s) { pressed(g, s, BUTTONS); for (const c of ['p-send', 'p-light']) show(g, c, s.send ? 1 : 0); showBroken(g, s) },
  grab: grab(BUTTONS, 1.1),
}
