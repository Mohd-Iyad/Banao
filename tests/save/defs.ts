// A few small parts, so these tests do not depend on the real parts
import type { Defs } from '../../src/model/geometry'
import type { PartDef, PinDef } from '../../src/parts/def'

const pin = (id: string, x: number, y: number, hole?: boolean): PinDef => ({ id, name: id, help: '', at: [x, y], role: 'passive', ...(hole && { hole }) })
const def = (d: Partial<PartDef> & Pick<PartDef, 'type' | 'mount' | 'pins'>): PartDef =>
  ({ name: d.type, group: 'Basic parts', words: [], help: '', size: [4, 4], anchor: [0, 0], props: [], controls: [], stateKeys: [], draw: () => '', ...d })
const holes: PinDef[] = []
for (let n = 1; n <= 30; n++) [...'abcdefghij'].forEach((c, i) => holes.push(pin(c + n, n, i, true)))

export const DEFS: Defs = {
  uno: def({ type: 'uno', mount: 'base', size: [27, 21], pins: ['13', '12', 'A0', '5V', 'GND.1'].map((id, i) => pin(id, i, 0)) }),
  breadboard: def({ type: 'breadboard', mount: 'base', size: [32, 10], pins: holes }),
  led: def({ type: 'led', mount: 'legs', pins: [pin('A', 0, 0), pin('K', 1, 0)],
    props: [{ id: 'color', name: 'Colour', kind: 'choice', default: 'red', choices: [{ value: 'red', name: 'Red' }, { value: 'green', name: 'Green' }] }] }),
  resistor: def({ type: 'resistor', mount: 'stretch', pins: [pin('1', 0, 0), pin('2', 4, 0)],
    props: [{ id: 'ohms', name: 'Resistance', kind: 'number', default: 220, min: 1, max: 1e7, unit: 'ohm' }] }),
}
