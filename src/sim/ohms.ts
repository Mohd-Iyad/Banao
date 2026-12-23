// The ohms and beep settings of the meter: the power is off, and the meter sends its own tiny current
import { buildNets } from '../model/nets'
import { type Project, partOf } from '../model/types'
import { PARTS } from '../parts'
import { Circuit, PROBE_OHMS, PROBE_VOLTS, makeModels } from './electric'
import type { Measure, MeasureResult } from './protocol'

/** Above this a real meter shows "no connection" */
const OPEN = 5e7

export function measure(p: Project, m: Measure, controls: Record<string, number | boolean> = {}): MeasureResult {
  const nets = buildNets(p, PARTS)
  if (nets.of(m.a) < 0 || nets.of(m.b) < 0) return { ok: false, why: 'Put both probes on a pin or a hole.' }
  if (nets.joined(m.a, m.b)) return { ok: true, ohms: 0 }
  for (const x of p.parts) if (['battery9v', 'supply', 'siggen'].includes(x.type) && [m.a, m.b].every(r => nets.joined(r, `${x.id}:+`) || nets.joined(r, `${x.id}:-`))) return { ok: false, why: 'You cannot measure the ohms of a battery or a power supply. Take it out first.' }
  const c = new Circuit(p, PARTS, nets, {
    us: 0, clock: 0, after: () => {}, trouble: () => {},
    control: (part, id) => { const d = PARTS[partOf(p, part)!.type].controls.find(x => x.id === id); return +(controls[`${part}.${id}`] ?? (d && d.kind !== 'press' ? d.default : 0)) },
  }, makeModels(p, PARTS), { probe: [m.a, m.b] })
  if (!c.engine.solve()) return { ok: false, why: 'Banao cannot work out this circuit.' }
  const amps = c.paths.at(-1)!.get(), ohms = amps > 0 ? PROBE_VOLTS / amps - PROBE_OHMS : Infinity
  return { ok: true, ohms: ohms > OPEN ? Infinity : Math.max(0, ohms) }
}
