import type { Bjt, Mosfet, OpAmp, Resistor } from '../../sim/circuit/types'
import { BJT, MOSFET, OPAMP } from '../../sim/circuit/presets'
import type { Branch, Kit, MakeModel, Terminal } from './types'
import { powered } from './power-check'
import { amps, slow, volts, watts } from './say'

const burned = (name: string, killer: number, max: number, why: string) => ({ kind: 'burned' as const, level: 'part' as const, symptom: `The ${name} burned out.`, explain: `It got ${watts(killer)} of heat, and it can only take about ${max} W. ${why} Click Replace part.` })

const bipolar = (type: 'npn' | 'pnp'): MakeModel => () => {
  let kit: Kit, t: Branch<Bjt>, broken = false, killer = 0; const heat = slow(1), max = 0.6, name = 'transistor'
  const base = type === 'npn' ? 'Connect its B leg to the pin through a resistor of about 1 kΩ, and use a MOSFET for a big motor.' : 'Pull its B leg to GND through a resistor of about 1 kΩ, and use a MOSFET for a big motor.'
  return {
    build(k) { kit = k; t = k.bjt('C', 'B', 'E', BJT[type === 'npn' ? '2N2222' : '2N2907']); t.dev.open = broken },
    tick(dt) {
      if (broken) return kit.trouble(burned(name, killer, max, base))
      const w = Math.abs(t.meanWatts) + Math.abs(t.dev.ib * (kit.volts('B') - kit.volts('E')))
      if (heat.add(w, dt) > max * 1.4) { broken = t.dev.open = true; killer = w; kit.touch() }
      else if (heat.value > max) kit.trouble({ kind: 'too-much-current', level: 'part', size: w, symptom: 'The transistor is very hot.', explain: `It is getting ${watts(w)} of heat, with ${amps(t.meanAmps)} through it. ${base}` })
    },
    read: () => ({ broken }),
    main: () => t,
    repair() { broken = t.dev.open = false; heat.clear(); kit.touch() },
  }
}
export const npn = bipolar('npn'), pnp = bipolar('pnp')

/** Heat a MOSFET can lose in open air without a metal cooler */
const FET_WATTS = 2
const fet = (type: 'nmos' | 'pmos'): MakeModel => () => {
  let kit: Kit, m: Branch<Mosfet>, broken = false, killer = 0; const heat = slow(3), n = type === 'nmos'
  const gateVolts = () => (kit.meanVolts('G') - kit.meanVolts('S')) * (n ? 1 : -1)
  const cure = () => kit.prop('model') === 'logic' ? `Give its G leg a full ${n ? '5 V' : '5 V less than S'}.` : `This kind needs about 10 V on G to turn on fully. Choose the logic level kind for a 5 V board.`
  return {
    build(k) {
      kit = k; const logic = k.prop('model') === 'logic'
      m = k.mosfet('D', 'G', 'S', n ? (logic ? MOSFET.IRLZ44N : MOSFET.IRF520) : logic ? { ...MOSFET.IRF9540, vth: 1.5, k: 20, rds: 0.05 } : MOSFET.IRF9540)
      // A gate leaks a tiny bit to S, so with no common ground it rests at "off"
      k.resistor('G', 'S', 1e9); m.dev.open = broken
    },
    tick(dt) {
      if (broken) return kit.trouble(burned('MOSFET', killer, FET_WATTS, cure()))
      const w = Math.abs(m.meanWatts)
      if (heat.add(w, dt) > FET_WATTS * 1.5) { broken = m.dev.open = true; killer = w; kit.touch(); return }
      if (kit.used('G') && (kit.used('D') || kit.used('S')) && kit.floating('G')) kit.trouble({ kind: 'gate', level: 'warn', pin: 'G', symptom: 'The MOSFET switches on and off by itself.', explain: `Nothing holds its G leg at a voltage. Add a 10 kΩ resistor from G to ${n ? 'GND' : 'S'}.` })
      else if (heat.value > FET_WATTS * 0.4 && Math.abs(m.amps) > 0.01) kit.trouble({ kind: 'gate', level: heat.value > FET_WATTS ? 'part' : 'warn', pin: 'G', size: w, symptom: 'The MOSFET is hot, and the part it switches is weak.', explain: `It is not fully on: G is only ${volts(Math.max(0, gateVolts()))} away from S, so ${watts(w)} is lost as heat. ${cure()}` })
    },
    read: () => ({ broken }),
    main: () => m,
    repair() { broken = m.dev.open = false; heat.clear(); kit.touch() },
  }
}
export const nmos = fet('nmos'), pmos = fet('pmos')

export const opamp: MakeModel = () => {
  let kit: Kit, a: Branch<OpAmp>[] = []
  const power = powered({ name: 'op-amp', min: 3, max: 32, plus: 'V+', minus: 'V-', signals: ['1IN+', '1IN-', '1OUT', '2IN+', '2IN-', '2OUT'] })
  return {
    build(k) {
      kit = k
      a = (['1', '2'] as const).filter(i => k.used(`${i}OUT`)).map(i => {
        // An input with nothing on it is held by the chip's own leak
        for (const p of [`${i}IN+`, `${i}IN-`]) if (!k.used(p) && !k.joined(p, `${i}OUT`)) k.resistor(p, 'V-', 1e8)
        const x = k.opamp(`${i}IN+`, `${i}IN-`, `${i}OUT`, 'V+', 'V-', OPAMP.LM358.gain); (x.dev as OpAmp & { headroom?: number }).headroom = OPAMP.LM358.headroom; return x
      })
      k.resistor('V+', 'V-', 7000)
    },
    tick(dt) { power.tick(kit, dt) },
    read: () => ({ broken: power.broken }),
    main: () => a[0],
    repair() { power.repair(); kit.touch() },
  }
}

/** Relay module: IN works a small transistor, which switches the coil. The contacts move 5 ms later. */
const COIL_OHMS = 70, MOVE_US = 5000, CLOSED = 0.05, OPEN = 1e9
export const relay: MakeModel = () => {
  let kit: Kit, coil: Branch<Resistor>, no: Branch<Resistor>, nc: Branch<Resistor>, wants = false, on = false, job = 0
  const power = powered({ name: 'relay', min: 4.5, max: 5.5, signals: ['IN'] })
  const contacts = () => { no.dev.ohms = on ? CLOSED : OPEN; nc.dev.ohms = on ? OPEN : CLOSED }
  const need = (t: Terminal) => kit.volts(t) - kit.volts('GND')
  return {
    build(k) {
      kit = k; coil = k.resistor('VCC', 'GND', wants ? COIL_OHMS : 2000); k.resistor('IN', 'GND', 5000)
      no = k.resistor('COM', 'NO', OPEN); nc = k.resistor('COM', 'NC', OPEN); contacts()
    },
    react() {
      const pull = !power.broken && need('IN') > (wants ? 1 : 2) && need('VCC') > (wants ? 2.5 : 3.8)
      if (pull === wants) return false
      wants = pull; coil.dev.ohms = pull ? COIL_OHMS : 2000
      const mine = ++job; kit.after(MOVE_US, () => { if (mine === job && on !== wants) { on = wants; contacts(); kit.touch() } })
      return true
    },
    tick(dt) { power.tick(kit, dt) },
    read: () => ({ on, broken: power.broken }),
    main: () => coil,
    repair() { power.repair(); kit.touch() },
  }
}
