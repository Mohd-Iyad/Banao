import type { Defs } from '../../src/model/geometry'
import { emptyProject, type Part, type Project, type Pt, type Wire } from '../../src/model/types'
import type { PartDef, PinDef, PinRole } from '../../src/parts/def'

const pin = (id: string, at: Pt, role: PinRole = 'passive', hole?: boolean): PinDef => ({ id, name: id, help: `${id} help`, at, role, ...(hole ? { hole } : {}) })
const part = (type: string, name: string, more: Partial<PartDef>): PartDef => ({ type, name, group: 'Basic parts', words: [], help: name, size: [5, 7], anchor: [2, 6], mount: 'legs', pins: [], props: [], controls: [], stateKeys: [], draw: () => '<rect width="50" height="70"/>', ...more })

const ROWS: Record<string, number> = { tp: 2, tn: 3, j: 6, i: 7, h: 8, g: 9, f: 10, e: 13, d: 14, c: 15, b: 16, a: 17, bn: 20, bp: 21 }
const holes: PinDef[] = [], joined: string[][] = [], cols = Array.from({ length: 30 }, (_, i) => i + 1)
for (const [row, y] of Object.entries(ROWS)) for (const c of cols) holes.push(pin(row + c, [c + 1, y], row.length > 1 ? row[1] === 'p' ? 'power' : 'ground' : 'passive', true))
for (const c of cols) joined.push([...'abcde'].map(r => r + c), [...'fghij'].map(r => r + c))
for (const r of ['tp', 'tn', 'bn', 'bp']) joined.push(cols.map(c => r + c))

/** Boxes with the real shape and pins of the first parts, so these tests do not depend on the drawings */
export const DEFS: Defs = {
  uno: part('uno', 'Uno-compatible board', { group: 'Boards', mount: 'base', size: [27, 21], anchor: [0, 0], pins: [
    ...['AREF', 'GND.3', '13', '12', '11', '10', '9', '8', '7'].map((id, i) => pin(id, [9 + i, 1], id.startsWith('GND') ? 'ground' : 'digital')),
    pin('3V3', [14, 20], 'power'), pin('5V', [15, 20], 'power'), pin('GND.1', [16, 20], 'ground'), pin('GND.2', [17, 20], 'ground'), pin('A0', [20, 20], 'analog')], joined: [['GND.1', 'GND.2', 'GND.3']] }),
  breadboard: part('breadboard', 'Breadboard', { group: 'Boards', mount: 'base', size: [33, 23], anchor: [0, 0], pins: holes, joined }),
  led: part('led', 'LED', { group: 'Lights', pins: [{ ...pin('A', [2, 6]), name: 'Long leg (+)' }, { ...pin('K', [3, 6]), name: 'Short leg (-)' }], props: [{ id: 'color', name: 'Colour', kind: 'choice', default: 'red', choices: [{ value: 'red', name: 'Red' }, { value: 'green', name: 'Green' }] }] }),
  resistor: part('resistor', 'Resistor', { mount: 'stretch', size: [5, 2], anchor: [0, 0], pins: [pin('1', [0, 0]), pin('2', [5, 0])], props: [{ id: 'ohms', name: 'Resistance', kind: 'number', default: 220, min: 1, max: 1e7, unit: 'Ω', choices: [220, 1000, 10000] }] }),
  battery: part('battery', 'Battery', { group: 'Power', mount: 'base', size: [6, 10], anchor: [0, 0], pins: [pin('+', [1, 1], 'power'), pin('-', [4, 1], 'ground')] }),
}
export const make = (parts: Part[], wires: Wire[] = []): Project => ({ ...emptyProject(), parts, wires })
export const wire = (id: string, from: string, to: string, more: Partial<Wire> = {}): Wire => ({ id, from, to, color: 'green', bends: [], ...more })
export const bb: Part = { id: 'bb1', type: 'breadboard', at: [0, 30], rot: 0 }
export const uno: Part = { id: 'uno', type: 'uno', at: [2, 2], rot: 0 }
export const led: Part = { id: 'led1', type: 'led', leads: { A: 'bb1:d10', K: 'bb1:d11' }, rot: 0 }
export const res: Part = { id: 'r1', type: 'resistor', leads: { 1: 'bb1:c5', 2: 'bb1:c10' }, rot: 0 }
