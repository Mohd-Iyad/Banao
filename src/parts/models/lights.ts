import type { Diode } from '../../sim/circuit/types'
import { LED } from '../../sim/circuit/presets'
import type { Branch, Kit, MakeModel } from './types'
import { amps, clamp, slow } from './say'

/** Full brightness on screen: about what a 220 ohm resistor gives from 5 V */
const BRIGHT_AMPS = 0.0135
/** An LED dies when its slow average current passes this. 60 mA does it in about a second. */
const BURN_AMPS = 0.035, HOT_AMPS = 0.028

/** Light follows current, so a flickering LED looks as bright as its average current */
export const light = (b: Branch<Diode>) => { const x = b.frameAmps / BRIGHT_AMPS; return x < 1e-5 ? 0 : clamp(x) }

export function junction() {
  const heat = slow(1)
  let killer = 0
  return {
    broken: false,
    tick(kit: Kit, d: Branch<Diode>, dt: number, name: string, pins: [string, string]) {
      if (this.broken) return kit.trouble({ kind: 'burned', level: 'part', symptom: `${name} burned out.`,
        explain: pins.some(p => kit.neighbours(p).includes('resistor'))
          ? `Its resistor is too small, so ${amps(killer)} went through it. An LED can only take about 20 mA. Click Replace part and use 220 Ω.`
          : `It has no resistor, so ${amps(killer)} went through it. An LED can only take about 20 mA. Click Replace part, then add a 220 Ω resistor.` })
      const now = d.meanAmps
      if (heat.add(now, dt) > BURN_AMPS) { this.broken = d.dev.open = true; killer = now; kit.touch(); return }
      if (heat.value > HOT_AMPS) kit.trouble({ kind: 'too-much-current', level: 'part', size: heat.value, symptom: `${name} is much too bright and hot.`, explain: `${amps(now)} is going through it. An LED should have about 20 mA or less. Use a bigger resistor, like 220 Ω.` })
    },
    repair() { this.broken = false; heat.clear() },
  }
}

export const led: MakeModel = () => {
  let kit: Kit, d: Branch<Diode>; const j = junction()
  return {
    build(k) { kit = k; d = k.diode('A', 'K', LED[k.prop('color') as keyof typeof LED] ?? LED.red); d.dev.open = j.broken },
    tick(dt) { j.tick(kit, d, dt, 'The LED', ['A', 'K']) },
    read: () => ({ bright: j.broken ? 0 : light(d), broken: j.broken }),
    main: () => d,
    repair() { j.repair(); d.dev.open = false; kit.touch() },
  }
}

const COLOURS = [['R', 'red', 'red'], ['G', 'green', 'blue'], ['B', 'blue', 'blue']] as const
export const rgbled: MakeModel = () => {
  let kit: Kit, d: Branch<Diode>[] = []; const j = COLOURS.map(junction)
  return {
    build(k) {
      kit = k; const anode = k.prop('common') === 'anode'
      d = COLOURS.map(([pin, , preset], i) => { const x = anode ? k.diode('K', pin, LED[preset]) : k.diode(pin, 'K', LED[preset]); x.dev.open = j[i].broken; return x })
    },
    tick(dt) { COLOURS.forEach(([pin, name], i) => j[i].tick(kit, d[i], dt, `The ${name} light in the RGB LED`, [pin, pin])) },
    read: () => ({ r: j[0].broken ? 0 : light(d[0]), g: j[1].broken ? 0 : light(d[1]), b: j[2].broken ? 0 : light(d[2]), broken: j.some(x => x.broken) }),
    main: () => d.reduce((a, b) => Math.abs(b.frameAmps) > Math.abs(a.frameAmps) ? b : a),
    repair() { j.forEach((x, i) => { x.repair(); d[i].dev.open = false }); kit.touch() },
  }
}

/** Ten LEDs that share nothing but their body */
export const ledbar: MakeModel = () => {
  const all = Array.from({ length: 10 }, (_, i) => ({ n: i + 1, a: `A${i + 1}`, k: `K${i + 1}`, j: junction() })); let kit: Kit, d: Branch<Diode>[] = []
  return {
    build(k) { kit = k; d = all.map(x => { const b = k.diode(x.a, x.k, LED[k.prop('color') as keyof typeof LED] ?? LED.red); b.dev.open = x.j.broken; return b }) },
    tick(dt) { all.forEach((x, i) => x.j.tick(kit, d[i], dt, `Light ${x.n} of the LED bar`, [x.a, x.k])) },
    read: () => ({ ...Object.fromEntries(all.map((x, i) => [`b${x.n}`, x.j.broken ? 0 : light(d[i])])), broken: all.some(x => x.j.broken) }),
    main: () => d.reduce((a, b) => Math.abs(b.frameAmps) > Math.abs(a.frameAmps) ? b : a),
    repair() { all.forEach((x, i) => { x.j.repair(); d[i].dev.open = false }); kit.touch() },
  }
}
