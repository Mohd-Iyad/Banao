import type { Source } from '../../sim/circuit/types'
import type { Branch, Kit, MakeModel } from './types'
import { amps, slow } from './say'

export const battery9v: MakeModel = () => {
  let kit: Kit, s: Branch<Source>; const heat = slow(0.1)
  return {
    build(k) { kit = k; s = k.source('+', '-', 9, 1.5) },
    tick(dt) {
      const i = -s.meanAmps
      if (heat.add(i, dt) > 1.5) kit.trouble({ kind: 'short', level: 'part', size: i, symptom: 'The battery is getting very hot.', explain: `${amps(i)} is flowing straight from + to -. That is a short circuit. Something must be in between, like a resistor or a motor.` })
      else if (i < -0.02) kit.trouble({ kind: 'too-much-voltage', level: 'part', size: -i, symptom: 'Electricity is being pushed into the battery.', explain: 'Another supply is stronger than the battery. Never join two supplies: this battery cannot be charged.' })
    },
    read: () => ({ broken: false }),
    main: () => s,
  }
}

export const supply: MakeModel = () => {
  let kit: Kit, s: Branch<Source>
  const set = () => { s.dev.volts = kit.control('volts'); s.dev.limit = Math.max(0.001, kit.control('limit')); s.dev.on = !!kit.control('on') }
  return {
    build(k) { kit = k; s = k.source('+', '-', 0, 0.02, 0.5); set() },
    control() { set(); kit.touch() },
    tick() {
      if (s.dev.on && s.dev.limiting && s.dev.volts > 1 && Math.abs(kit.meanVolts('+') - kit.meanVolts('-')) < 0.3)
        kit.trouble({ kind: 'short', level: 'part', symptom: 'The power supply is short-circuited.', explain: `Its + and - are joined with nothing in between. The amp limit is holding it at ${amps(s.dev.limit!)}.` })
    },
    read: () => ({ volts: s.dev.on ? Math.max(0, kit.meanVolts('+') - kit.meanVolts('-')) : 0, amps: s.dev.on ? Math.abs(s.frameAmps) : 0, limiting: s.dev.on && s.dev.limiting, setVolts: kit.control('volts'), setLimit: kit.control('limit'), broken: false }),
    main: () => s,
  }
}
