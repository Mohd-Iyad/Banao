// The ESP boards as electrical parts: power from USB or VIN, a 3.3 V supply, and pins that must never get more than 3.3 V.
import type { EspBoard } from '../../compiler/boards'
import { espNumber, espPin, SPECS } from '../../sim/board/specs'
import type { PinDrive } from '../../sim/board/types'
import type { Diode, Resistor, Source } from '../../sim/circuit/types'
import type { Branch, Kit, Model } from './types'
import { amps, slow, volts } from './say'
import { type BoardModel, type BoardPin, floatingHelp, wander } from './uno'

const PIN_OHMS = 30, PULL_OHMS = 45_000, DAC_OHMS = 100
const USB_VOLTS = 5, USB_AMPS = 0.5, V3_AMPS = 0.5
/** The board itself uses this much, mostly for its radio */
const OWN_AMPS = 0.08
/** What one pin can give */
const PIN_AMPS: Record<EspBoard, number> = { esp32: 0.04, esp8266: 0.012, esp32s3: 0.04, esp32c3: 0.04 }
const GUARD = { is: 1e-12, n: 1, rs: 5 }

export const esp = (type: EspBoard) => (): Model => {
  const spec = SPECS[type], top = spec.volts, limit = PIN_AMPS[type], number = (id: string) => espNumber(type, id)
  let kit: Kit, usb: Branch<Source>, v3: Branch<Source>, load: Branch<Resistor>
  let broken = false, why = '', held = false, blocked = '', first = true, sagging = false
  const pins = new Map<string, BoardPin>(spec.pins.map(id => [id, { id, drive: { mode: 'input', high: false } as PinDrive, out: null, level: false, worst: 0, worstVolts: 0 }])), all = [...pins.values()]
  const over = slow(0.1), hurt = slow(0.2)
  let wired: BoardPin[] = []
  const strain = new Map<string, { extra: number; until: number }>()
  const set = (p: BoardPin) => {
    const s = p.out; if (!s) return
    if (broken) { s.dev.on = false; return }
    const d = p.drive, rest = p.id === spec.heard && d.mode !== 'output'
    s.dev.on = rest || d.mode !== 'input'
    s.dev.volts = d.volts !== undefined ? d.volts * model.rail / top : rest || d.high ? model.rail : 0
    s.dev.ohms = rest ? 1000 : d.mode === 'output' ? d.volts === undefined ? PIN_OHMS : DAC_OHMS : PULL_OHMS
  }
  const die = (text: string) => { broken = true; why = text; usb.dev.on = v3.dev.on = false; all.forEach(set); kit.touch() }
  /** Some pins choose how the chip starts. At the wrong level it waits for a new program for ever. */
  const starts = (): string => {
    const wrong = (id: string, bad: 'low' | 'high') => kit.used(id) && !kit.floating(id) && (bad === 'low' ? kit.volts(id) < spec.low : kit.volts(id) > spec.high)
    if (type === 'esp32') return wrong('12', 'high') ? '12' : ''
    if (type === 'esp32s3') return wrong('0', 'low') ? '0' : wrong('45', 'high') ? '45' : ''
    if (type === 'esp32c3') return wrong('9', 'low') ? '9' : ''
    return ['D3', 'D4', 'TX'].find(id => wrong(id, 'low')) ?? (wrong('D8', 'high') ? 'D8' : '')
  }
  const model: BoardModel = {
    running: false, seed: 1, lights: { TX: 0, RX: 0, L: 0 }, rail: top, powered: true,
    get resetHeld() { return held || !!blocked }, get broken() { return broken }, get wired() { return wired },
    pin: id => pins.get(id)!,
    build(k) {
      kit = k
      const plug = k.node(), risky = k.used('VIN') || k.present('battery9v', 'supply', 'siggen', 'motor', 'inductor')
      usb = k.source(plug, 'GND.1', USB_VOLTS, 0.15, USB_AMPS); usb.dev.on = !broken
      k.diode(plug, 'VIN', { is: 1e-6, n: 1, rs: 0.1 })
      v3 = k.source('3V3', 'GND.1', top, 0.1, V3_AMPS); v3.dev.on = !broken
      load = k.resistor('VIN', 'GND.1', USB_VOLTS / OWN_AMPS)
      for (const q of ['EN', 'RST']) if (k.used(q) && (type !== 'esp32' || q === 'EN')) k.resistor(q, '3V3', 10_000)
      // The boards have these resistors, to start in the right way
      if (type === 'esp8266') { for (const q of ['D3', 'D4', 'TX']) if (k.used(q)) k.resistor(q, '3V3', 10_000); if (k.used('D8')) k.resistor('D8', 'GND.1', 10_000) }
      wired = []
      for (const p of all) {
        p.out = k.used(p.id) ? k.source(p.id, 'GND.1', 0, PIN_OHMS) : null; if (!p.out) continue
        wired.push(p); set(p)
        if (risky) { p.toRail = k.diode(p.id, '3V3', GUARD); p.toGround = k.diode('GND.1', p.id, GUARD) }
      }
    },
    drive(id, d) { const p = pins.get(id)!; p.drive = d; if (p.out) { set(p); kit.touch() } },
    react() {
      const m = model as { rail: number; powered: boolean }, v = broken ? 0 : kit.volts('3V3')
      if (first) { first = false; blocked = starts() }
      held = (['EN', 'RST'] as const).some(q => (type !== 'esp32' || q === 'EN') && kit.used(q) && kit.volts(q) < 0.8)
      m.powered = v > 2.7
      let changed = false
      // The 3.3 V supply needs about a volt more than it gives
      const give = broken ? 0 : Math.max(0, Math.min(top, kit.volts('VIN') - 1)); if (Math.abs(give - v3.dev.volts) > 0.05 || (give === top && v3.dev.volts !== top)) { v3.dev.volts = give; changed = true }
      if (Math.abs(v - m.rail) < 0.05) {
        // Looked at only when the pins have followed their supply. Before that they seem to give far too much.
        for (const p of wired) if (p.drive.mode === 'output') { const i = Math.abs(p.out!.amps); if (i > p.worst) { p.worst = i; p.worstVolts = kit.volts(p.id) } }
        return changed
      }
      m.rail = v; sagging = true; for (const p of wired) if (p.drive.high || p.drive.volts) { set(p); changed = true }
      return changed
    },
    tick(dt) {
      if (broken) return kit.trouble({ kind: 'burned', level: 'part', symptom: 'The board is damaged.', explain: `${why} Click Replace part, and check the wires before you run again.` })
      if (blocked) kit.trouble({ kind: 'start-pin', level: 'part', pin: blocked, symptom: 'The board does not start.', explain: `Pin ${blocked} is held at ${['12', '45', 'D8'].includes(blocked) ? '3.3 V' : '0 V'} while the board starts, and then the program does not run. Move that wire to another pin.` })
      if (type === 'esp8266') { const q = ['CLK', 'CMD', 'SD0', 'SD1', 'SD2', 'SD3'].find(q => kit.used(q)); if (q) kit.trouble({ kind: 'start-pin', level: 'warn', pin: q, symptom: `Something is connected to ${q}.`, explain: 'The board uses that pin for its own memory. A real board would stop. Move the wire to one of the pins D1 to D7.' }) }
      let total = 0; const sagged = sagging; sagging = false
      for (const p of wired) {
        if (p.drive.mode === 'output') total += Math.abs(p.out!.meanAmps)
        const worst = p.worst, v = p.worstVolts, name = `Pin ${p.id}`, near = kit.neighbours(p.id); p.worst = p.drive.mode === 'output' && !sagged ? Math.abs(p.out!.amps) : 0; p.worstVolts = kit.volts(p.id)
        if (worst > 0.06 && (p.drive.high ? v < 0.35 * top : v > 0.65 * top) && near.length === 0)
          kit.trouble({ kind: 'short', level: 'part', pin: p.id, size: worst, symptom: `${name} is short-circuited.`, explain: `${amps(worst)} is flowing through it. It is joined straight to ${p.drive.high ? 'GND' : 'power'}. A pin can only take ${amps(limit)}, so a real board could be damaged.` })
        else if (worst > limit) kit.trouble({ kind: 'too-much-current', level: 'part', pin: p.id, size: worst, symptom: `${name} is giving too much electricity.`, explain: `${amps(worst)} is going through it, and it can only take ${amps(limit)}. ${near.includes('motor') ? 'A motor needs a transistor or MOSFET and its own power.' : 'Add a resistor, like 220 Ω.'}` })
        // What the pin itself sends into a sagging supply does not come from outside
        const own = Math.max(0, -p.out!.meanAmps), up = p.toRail ? Math.max(0, p.toRail.meanAmps - own) : 0, down = p.toGround?.meanAmps ?? 0
        // A signal can go too far both ways: the worse side counts
        const extra = up >= down ? up : -down
        // A short pulse counts too: ECHO is only high for a moment
        if (Math.abs(extra) > (sagged ? 5e-3 : 1e-3)) strain.set(p.id, { extra, until: kit.us + 300_000 })
        const strained = strain.get(p.id)
        if (strained && kit.us < strained.until) {
          kit.trouble({ kind: 'too-much-voltage', level: 'part', pin: p.id, symptom: `${name} is getting a voltage it cannot take.`, explain: strained.extra < 0 ? 'Less than 0 V is going into it. A pin of this board can only take 0 to 3.3 V.' : near.includes('hcsr04') ? 'ECHO gives 5 V, and this pin can only take 3.3 V. Put a 1 kΩ resistor between them, and a 2 kΩ resistor from the pin to GND.' : 'More than 3.3 V is going into it, and that can damage a real board. Give the part 3V3 instead of VIN, or put two resistors in between.' })
          if (hurt.add(Math.abs(extra) > 0.03 ? 1 : 0, dt) > 0.8) return die(`${extra > 0 ? 'More than 3.3 V' : 'Less than 0 V'} went into pin ${p.id}.`)
        }
        if (model.running && !model.resetHeld && p.drive.mode === 'input' && p.id !== spec.heard && kit.floating(p.id)) {
          const t = floatingHelp(p.id, near, espPin(type, number(p.id)).output); if (t) kit.trouble(t)
        }
      }
      const out3 = Math.max(0, -v3.meanAmps), v = kit.meanVolts('3V3'), vin = kit.meanVolts('VIN')
      if (over.add(v > 4 || v < -0.5 ? 1 : 0, dt) > 0.6) return die(`${volts(v)} went into the 3V3 pin.`)
      if (vin > 13) return die(`${volts(vin)} went into VIN. It can only take about 9 V.`)
      if (vin > 9.6) kit.trouble({ kind: 'too-much-voltage', level: 'part', pin: 'VIN', size: vin, symptom: 'The board is getting very hot.', explain: `${volts(vin)} is going into VIN. Use 5 to 9 V.` })
      if (v > 3.6) kit.trouble({ kind: 'too-much-voltage', level: 'part', pin: '3V3', size: v, symptom: 'The 3V3 pin is getting too much voltage.', explain: `${volts(v)} is on it. Connect a battery to VIN instead, never to 3V3.` })
      else if (v3.dev.limiting && v < 2.5) kit.trouble({ kind: 'short', level: 'part', pin: '3V3', symptom: 'The board has switched off.', explain: '3V3 is joined to GND with almost nothing in between. That is a short circuit. Find the wire that joins them and take it out.' })
      else if (usb.dev.limiting && vin < 3.5) kit.trouble({ kind: 'short', level: 'part', pin: 'VIN', symptom: 'The board has switched off.', explain: 'VIN is joined to GND with almost nothing in between. That is a short circuit. Find the wire that joins them and take it out.' })
      else if (usb.dev.limiting || v3.dev.limiting) kit.trouble({ kind: 'too-much-current', level: 'part', pin: v3.dev.limiting ? '3V3' : 'VIN', symptom: 'The board does not have enough power.', explain: `The parts want more than the ${amps(USB_AMPS)} that a USB cable can give. Give big parts their own power.` })
      const want = vin > 2 ? vin / (OWN_AMPS + out3 + total) : USB_VOLTS / OWN_AMPS
      if (Math.abs(want / load.dev.ohms - 1) > 0.03) { load.dev.ohms = want; kit.touch() }
    },
    noise: (id, us) => wander(spec.pins.indexOf(id) + model.seed * 31, us) * top / 5,
    read: () => ({ on: !broken && model.rail > 2.5, L: broken ? 0 : model.lights.L, ...(spec.rgb && { rgb: broken ? '000000' : model.lights.rgb ?? '000000' }), broken }),
    main: () => usb,
    repair() { broken = false; strain.clear(); over.clear(); hurt.clear(); usb.dev.on = v3.dev.on = true; (model as { rail: number }).rail = top; all.forEach(set); kit.touch() },
  }
  return model
}
