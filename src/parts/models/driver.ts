import type { Resistor, Source } from '../../sim/circuit/types'
import type { Branch, Kit, MakeModel } from './types'
import { amps, slow, volts } from './say'

/** Motor driver with two halves. Each output is switched to the battery or to GND by a strong transistor. Its old kind of transistor keeps almost a volt for itself, so a motor gets about 2 V less than the battery gives. */
const CLOSED = 0.4, OPEN = 1e9
interface Bridge { name: string; plus: string; five: string; /** It makes 5 volts from the battery */ gives: boolean; most: number; loses: number; sides: { on: string; pairs: [input: string, out: string][] }[] }
const bridge = (o: Bridge): MakeModel => () => {
  const KEEPS = { is: 1e-14, n: 1, rs: o.loses }
  let kit: Kit, five: Branch<Source>, broken = false, killer = 0
  let outs: { input: string; enable: string; name: string; up: Branch<Resistor>; down: Branch<Resistor>; high: boolean; live: boolean }[] = []
  const heat = slow(0.5), v = (pin: string) => kit.volts(pin) - kit.volts('GND')
  const awake = () => !broken && v(o.plus) > 4.5 && v(o.five) > 4
  return {
    build(k) {
      kit = k; five = k.source(o.five, 'GND', 5, 0.5, 0.5); five.dev.on = false; k.resistor(o.plus, 'GND', 1500); if (!o.gives) k.resistor(o.five, 'GND', 250); outs = []
      for (const { on, pairs } of o.sides) {
        k.resistor(on, k.used(on) || !o.gives ? 'GND' : o.five, 20_000)
        for (const [input, name] of pairs) {
          k.resistor(input, 'GND', 20_000)
          const top = k.node(), low = k.node(); k.diode(o.plus, top, KEEPS); k.diode(name, low, KEEPS)
          outs.push({ input, enable: on, name, up: k.resistor(top, name, OPEN), down: k.resistor(low, 'GND', OPEN), high: false, live: false })
          k.diode(name, o.plus, { is: 1e-9, n: 1.5, rs: 0.1 }); k.diode('GND', name, { is: 1e-9, n: 1.5, rs: 0.1 })
        }
      }
    },
    react() {
      let changed = false
      // Its own 5 V supply starts when the battery has enough
      const own = o.gives && !broken && v(o.plus) > (five.dev.on ? 6.5 : 7); if (own !== five.dev.on) { five.dev.on = own; changed = true }
      const ok = awake()
      for (const q of outs) {
        const live = ok && v(q.enable) > (q.live ? 1.3 : 1.7), high = v(q.input) > (q.high ? 1.3 : 1.7); if (live === q.live && high === q.high) continue
        q.live = live; q.high = high; q.up.dev.ohms = live && high ? CLOSED : OPEN; q.down.dev.ohms = live && !high ? CLOSED : OPEN; changed = true
      }
      return changed
    },
    tick(dt) {
      if (broken) return kit.trouble({ kind: 'burned', level: 'part', symptom: `The ${o.name} burned out.`, explain: killer > o.most ? `${amps(killer)} went through it. It can take about ${amps(o.most)}. Click Replace part, and look for wires that touch.` : 'It got too much voltage. Click Replace part, and check where its power comes from.' })
      const most = Math.max(...outs.map(q => Math.max(Math.abs(q.up.meanAmps), Math.abs(q.down.meanAmps)))), battery = kit.meanVolts(o.plus) - kit.meanVolts('GND')
      if (heat.add(most, dt) > o.most || battery > 36 || !o.gives && kit.meanVolts(o.five) - kit.meanVolts('GND') > 7) { broken = true; killer = most; for (const q of outs) q.up.dev.ohms = q.down.dev.ohms = OPEN; five.dev.on = false; kit.touch(); return }
      if (outs.some(q => kit.used(q.name) || kit.used(q.input)) && !awake() && battery > -0.5) kit.trouble(battery > 4.5 ? { kind: 'unpowered', level: 'warn', pin: o.five, symptom: `The ${o.name} does not work.`, explain: `The chip itself has no power. Connect ${o.five} to ${kit.power(5)}.` } : { kind: 'unpowered', level: 'warn', pin: o.plus, symptom: `The ${o.name} does not work.`, explain: battery < 0.5 ? `It has no power for the motors. Connect ${o.plus} to the + of a battery and GND to its -.` : `It is only getting ${volts(battery)}. It needs a battery of 7 to 12 V.` })
      if (battery < -0.5) kit.trouble({ kind: 'reversed', level: 'part', pin: o.plus, symptom: `The ${o.name} does not work.`, explain: `Its battery is the wrong way round. Connect ${o.plus} to the + and GND to the -.` })
    },
    read: () => ({ on: awake(), broken }),
    main: () => outs.reduce<Branch<Resistor>>((a, q) => Math.abs(q.up.frameAmps) > Math.abs(a.frameAmps) ? q.up : a, outs[0].up),
    repair() { broken = false; heat.clear(); for (const q of outs) q.live = false; kit.touch() },
  }
}
export const l298n = bridge({ name: 'motor driver', plus: '12V', five: '5V', gives: true, most: 2, loses: 0.05, sides: [{ on: 'ENA', pairs: [['IN1', 'OUT1'], ['IN2', 'OUT2']] }, { on: 'ENB', pairs: [['IN3', 'OUT3'], ['IN4', 'OUT4']] }] })
export const l293d = bridge({ name: 'motor chip', plus: 'VCC2', five: 'VCC1', gives: false, most: 0.7, loses: 0.5, sides: [{ on: 'EN1', pairs: [['1A', '1Y'], ['2A', '2Y']] }, { on: 'EN2', pairs: [['3A', '3Y'], ['4A', '4Y']] }] })
