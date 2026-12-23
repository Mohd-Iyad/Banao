import type { Resistor, Source } from '../../sim/circuit/types'
import { BUTTONS, PAD, SENDS } from '../keys'
import type { Branch, Kit, MakeModel } from './types'
import { powered } from './power-check'

const OPEN = 1e9, CLOSED = 50
/** Each key joins its row to its column, through a printed track that is not a good wire */
export const keypad: MakeModel = () => {
  let kit: Kit, keys: Branch<Resistor>[] = []
  const set = () => keys.forEach((r, i) => { r.dev.ohms = kit.control(PAD[i].id) ? CLOSED : OPEN })
  return {
    build(k) { kit = k; keys = PAD.map((_, i) => k.resistor(`R${(i >> 2) + 1}`, `C${i % 4 + 1}`, OPEN)); set() },
    control() { set(); kit.touch() },
    read: () => ({ ...Object.fromEntries(PAD.map(k => [k.id, !!kit.control(k.id)])), broken: false }),
    main: () => keys[Math.max(0, PAD.findIndex(k => kit.control(k.id)))],
  }
}

/** One message of the usual kind (NEC): a long flash, 32 bits, and a short flash. The numbers are flashes and pauses in turn, in microseconds. */
const message = (command: number) => {
  const out = [9000, 4500]; for (const b of [0, 0xff, command, command ^ 0xff]) for (let i = 0; i < 8; i++) out.push(562, b >> i & 1 ? 1687 : 562)
  return [...out, 562]
}
/** While the button stays down, this follows every 108 ms */
const AGAIN = [9000, 2250, 562], EVERY_US = 108_000
export const remote: MakeModel = () => {
  let kit: Kit, out: Branch<Source>, held = '', next = '', busy = false, light = false
  const power = powered({ name: 'infrared receiver', min: 2.7, max: 5.5, signals: ['OUT'] })
  // The receiver pulls OUT low while it sees the light
  const flash = (on: boolean) => { light = on; const pull = on && power.ok(kit); if (pull !== out.dev.on) { out.dev.on = pull; kit.touch() } }
  function send(steps: number[]) {
    busy = true
    const go = (i: number) => { flash(i % 2 === 0 && i < steps.length); if (i < steps.length) kit.after(steps[i], () => go(i + 1)) }
    go(0)
    kit.after(EVERY_US, () => { if (next) { const k = next; next = ''; send(message(SENDS[k])) } else if (held) send(AGAIN); else busy = false })
  }
  return {
    build(k) { kit = k; k.resistor('VCC', 'OUT', 30_000); out = k.source('OUT', 'GND', 0, 100); out.dev.on = light && power.ok(k); k.resistor('VCC', 'GND', 5000) },
    control(id) { if (kit.control(id)) { held = next = id; if (!busy) { next = ''; send(message(SENDS[id])) } } else if (held === id) held = '' },
    tick(dt) { power.tick(kit, dt) },
    read: () => ({ ...Object.fromEntries(BUTTONS.map(k => [k.id, !!kit.control(k.id)])), send: busy, broken: power.broken }),
    main: () => out,
    repair() { power.repair(); kit.touch() },
  }
}
