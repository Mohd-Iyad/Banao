import type { Capacitor, Diode, Inductor, Resistor } from '../../sim/circuit/types'
import { DIODE, zener as ZENER } from '../../sim/circuit/presets'
import type { Branch, Kit, MakeModel } from './types'
import { amps, clamp, ohms, slow, volts, watts } from './say'

const OPEN = 1e9
/** A normal small resistor can turn 0.25 W into heat */
const RESISTOR_WATTS = 0.25, RESISTOR_BURN = 0.45

export const resistor: MakeModel = () => {
  let kit: Kit, r: Branch<Resistor>, broken = false, killer = 0; const heat = slow(3)
  const value = () => Math.max(0.1, +kit.prop('ohms'))
  return {
    build(k) { kit = k; r = k.resistor('1', '2', broken ? OPEN : value()) },
    tick(dt) {
      const name = `The ${ohms(value())} resistor`
      if (broken) return kit.trouble({ kind: 'burned', level: 'part', symptom: `${name} burned out.`, explain: `It got ${watts(killer)} of heat, and it can only take 0.25 W. Click Replace part, then use a bigger resistance or less voltage.` })
      const w = r.meanWatts
      if (heat.add(w, dt) > RESISTOR_BURN) { broken = true; killer = w; r.dev.ohms = OPEN; kit.touch() }
      else if (heat.value > RESISTOR_WATTS * 1.02) kit.trouble({ kind: 'too-much-current', level: 'part', size: w, symptom: `${name} is very hot.`, explain: `It is getting ${watts(w)} of heat, and it can only take 0.25 W. Use a bigger resistance or less voltage.` })
    },
    read: () => ({ broken }),
    main: () => r,
    repair() { broken = false; heat.clear(); r.dev.ohms = value(); kit.touch() },
  }
}

export const diode: MakeModel = () => {
  let kit: Kit, d: Branch<Diode>, broken = false, killer = 0; const heat = slow(1)
  return {
    build(k) { kit = k; d = k.diode('A', 'K', DIODE['1N4007']); d.dev.open = broken },
    tick(dt) {
      if (broken) return kit.trouble({ kind: 'burned', level: 'part', symptom: 'The diode burned out.', explain: `${amps(killer)} went through it, and it can only take 1 A. Check which way round it is: the stripe goes towards the + side when it protects a motor.` })
      if (heat.add(d.meanAmps, dt) > 1.5) { broken = d.dev.open = true; killer = d.meanAmps; kit.touch() }
      else if (heat.value > 1.05) kit.trouble({ kind: 'too-much-current', level: 'part', size: heat.value, symptom: 'The diode is very hot.', explain: `${amps(d.meanAmps)} is going through it, and it can only take 1 A.` })
    },
    read: () => ({ broken }),
    main: () => d,
    repair() { broken = d.dev.open = false; heat.clear(); kit.touch() },
  }
}

/** The small glass kind can turn half a watt into heat */
const ZENER_WATTS = 0.5, ZENER_BURN = 0.75
export const zener: MakeModel = () => {
  let kit: Kit, d: Branch<Diode>, broken = false, killer = 0; const heat = slow(1), cure = 'Put a bigger resistor between it and the + side.'
  return {
    build(k) { kit = k; d = k.diode('A', 'K', ZENER(+k.prop('volts'))); d.dev.open = broken },
    tick(dt) {
      if (broken) return kit.trouble({ kind: 'burned', level: 'part', symptom: 'The Zener diode burned out.', explain: `It got ${watts(killer)} of heat, and it can only take 0.5 W. ${cure} Then click Replace part.` })
      const w = d.meanWatts
      if (heat.add(w, dt) > ZENER_BURN) { broken = d.dev.open = true; killer = w; kit.touch() }
      else if (heat.value > ZENER_WATTS) kit.trouble({ kind: 'too-much-current', level: 'part', size: w, symptom: 'The Zener diode is very hot.', explain: `It is getting ${watts(w)} of heat, with ${amps(d.meanAmps)} through it. It can only take 0.5 W. ${cure}` })
    },
    read: () => ({ broken }),
    main: () => d,
    repair() { broken = d.dev.open = false; heat.clear(); kit.touch() },
  }
}

export const capacitor: MakeModel = () => {
  let c: Branch<Capacitor>
  return { build(k) { c = k.capacitor('1', '2', +k.prop('uF') * 1e-6) }, read: () => ({ broken: false }), main: () => c }
}

const ECAP_VOLTS = 25
export const ecap: MakeModel = () => {
  let kit: Kit, c: Branch<Capacitor>, broken = false, why = ''; const heat = slow(0.5)
  const farads = () => +kit.prop('uF') * 1e-6
  return {
    build(k) { kit = k; c = k.capacitor('+', '-', broken ? 1e-12 : farads()) },
    tick(dt) {
      if (broken) return kit.trouble({ kind: 'burned', level: 'part', symptom: 'The capacitor popped.', explain: `${why} Click Replace part.` })
      const v = kit.meanVolts('+') - kit.meanVolts('-')
      if (heat.add(v < -1 || v > ECAP_VOLTS + 1 ? 1 : 0, dt) > 0.8) {
        broken = true; c.dev.farads = 1e-12; kit.touch()
        why = v < 0 ? `It was the wrong way round, with ${volts(-v)} on its - leg. The leg beside the stripe goes to GND.` : `It got ${volts(v)}, and it can only take ${ECAP_VOLTS} V.`
      } else if (v < -0.5) kit.trouble({ kind: 'reversed', level: 'part', pin: '-', symptom: 'The capacitor is the wrong way round.', explain: 'This kind has a + leg and a - leg. The leg beside the stripe goes to GND.' })
      else if (v > ECAP_VOLTS) kit.trouble({ kind: 'too-much-voltage', level: 'part', size: v, symptom: 'The capacitor is getting too much voltage.', explain: `It is getting ${volts(v)}, and it can only take ${ECAP_VOLTS} V.` })
    },
    read: () => ({ broken }),
    main: () => c,
    repair() { broken = false; heat.clear(); c.dev.farads = farads(); c.dev.volts = 0; kit.touch() },
  }
}

export const inductor: MakeModel = () => {
  let kit: Kit, l: Branch<Inductor>
  return {
    build(k) { kit = k; const mh = +k.prop('mH'); l = k.inductor('1', '2', mh / 1000, clamp(0.3 * Math.sqrt(mh), 0.05, 20)) },
    tick() { if (Math.abs(l.meanAmps) > 1.5) kit.trouble({ kind: 'too-much-current', level: 'part', size: Math.abs(l.meanAmps), symptom: 'The coil is very hot.', explain: `${amps(l.meanAmps)} is going through it, and it can only take about 1 A.` }) },
    read: () => ({ broken: false }),
    main: () => l,
  }
}
