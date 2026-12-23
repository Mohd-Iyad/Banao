import { describe, expect, it } from 'vitest'
import { realBuild } from '../../src/extras/realBuild'
import { end, start } from '../../src/extras/say'
import { buildNets } from '../../src/model/nets'
import { emptyProject, type Project, type Ref, ref } from '../../src/model/types'
import { PARTS } from '../../src/parts'
import { CIRCUITS } from './hunts'

/** Reads the printed sentences the way a person does, and builds the wires again */
function rebuilt(p: Project): Project {
  const pins = new Map<string, Ref>(); for (const x of p.parts) for (const q of PARTS[x.type].pins) { const r = ref(x.id, q.id), t = end(p, r); if (!pins.has(t)) pins.set(t, r); else expect(buildNets({ ...p, wires: [] }, PARTS).joined(pins.get(t)!, r), t).toBe(true); pins.set(start(p, r), pins.get(t)!) }
  const wires = realBuild(p).joints.flatMap(g => g.list).map((j, i) => {
    const body = /^(.*), (?:its own|\w+) wire$/.exec(j.text)![1], cut = [...body.matchAll(/ to /g)].map(m => [body.slice(0, m.index), body.slice(m.index + 4)]).filter(([a, b]) => pins.has(a) && pins.has(b)); expect(cut.length, j.text).toBe(1)
    return { id: `x${i}`, from: pins.get(cut[0][0])!, to: pins.get(cut[0][1])!, color: 'black' as const, bends: [] }
  })
  return { ...p, wires }
}
const nets = (p: Project) => buildNets(p, PARTS).groups.map(g => [...g].sort().join(' ')).sort()

for (const [name, p] of Object.entries(CIRCUITS)) describe(name, () => {
  const b = realBuild(p), all = b.joints.flatMap(g => g.list)
  it('the list of wires makes exactly the same circuit', () => { expect(nets(rebuilt(p))).toEqual(nets(p)); expect(all.map(j => j.id).sort()).toEqual(p.wires.map(w => w.id).sort()); expect(all.map(j => j.n)).toEqual(all.map((_, i) => i + 1)) })
  it('every leg that is plugged in has its place, and every part is in the shopping list', () => {
    expect(b.places.map(x => x.id).sort()).toEqual(p.parts.map(x => x.id).sort())
    for (const x of p.parts) expect(b.places.find(y => y.id === x.id)!.legs.length).toBe(Object.keys(x.leads ?? {}).length)
    expect(b.places.every(x => x.how)).toBe(true); const n = (re: RegExp) => b.needs.filter(x => re.test(x.name)).reduce((s, x) => s + x.count, 0)
    expect(n(/^LED/)).toBe(p.parts.filter(x => x.type === 'led').length); expect(n(/^Resistor/)).toBe(p.parts.filter(x => x.type === 'resistor').length)
  })
  if (process.env.SHOW) it('show', async () => { (await import('node:fs')).appendFileSync('.scratch/extras/real.txt', `\n### ${name}\n${b.needs.map(x => `${x.count} ${x.name} (${x.detail ?? ''}) ${x.rare ? 'RARE' : ''}`).join('\n')}\n${b.places.map(x => `* ${x.name}: ${x.legs.map(l => l.join(' in ')).join(', ')}. ${x.how}`).join('\n')}\n${b.joints.map(g => `${g.title}\n${g.list.map(j => `  ${j.n}. ${j.text}`).join('\n')}`).join('\n')}\nWARN ${b.warnings.join('\nWARN ')}\n${b.upload.join('\n')}\n${b.trouble.map(t => t.join(' -> ')).join('\n')}\n`) })
})

describe('what the circuit needs to be told', () => {
  const night = CIRCUITS['example night-light'], fan = realBuild(CIRCUITS['example fan']), relay = realBuild(CIRCUITS['example relay-lamp']), battery = realBuild(CIRCUITS['example battery-light'])
  it('stripes in words', () => { expect(realBuild(night).needs.find(x => x.name === 'Resistor, 220 Ω')?.detail).toBe('Stripes: red, red, brown, gold') })
  it('ground first, then power, then signals', () => { expect(realBuild(night).joints.map(g => g.title)).toEqual(['Ground wires', 'Power wires', 'The other wires']); expect(realBuild(night).joints[1].list[0].text).toBe('5V on the board to j10 on the breadboard, red wire') })
  it('the battery comes last', () => { expect(fan.joints.at(-1)!.title).toBe('Last: the battery'); expect(fan.joints.at(-1)!.list.length).toBe(1) })
  it('warnings fit the circuit', () => {
    expect(fan.warnings.join(' ')).toMatch(/Never connect a motor straight to a pin.*MOSFET switches it.*diode.*joined on purpose/); expect(relay.warnings.join(' ')).toMatch(/stays apart.*from the wall/)
    expect(realBuild(night).warnings.join(' ')).not.toMatch(/motor straight|battery|relay/); expect(fan.needs.filter(x => x.rare).map(x => x.name)).toEqual(['N-type MOSFET'])
    const direct: Project = { ...emptyProject(), parts: [{ id: 'uno', type: 'uno', at: [0, 0] }, { id: 'motor1', type: 'motor', at: [40, 0] }], wires: [{ id: 'w1', from: 'uno:9', to: 'motor1:+', color: 'yellow', bends: [] }] }
    expect(realBuild(direct).warnings.join(' ')).toMatch(/Do not build this as it is/)
  })
  it('without a board there is no code to upload', () => { expect(battery.code).toBeNull(); expect(battery.upload).toEqual([]) })
  it('an empty table is fine', () => { expect(realBuild(emptyProject()).joints).toEqual([]) })
})
