// Hidden checks: a clean copy of the circuit runs as fast as it can, and its behaviour is compared with what the lesson expects
import type { Program } from '../compiler/types'
import { test } from '../lessons/expect'
import type { Check } from '../lessons/types'
import { createWatch } from '../lessons/watch'
import type { Project } from '../model/types'
import { HZ, World } from './world'

/** One look at the circuit, in simulated seconds */
const LOOK = 0.01
/** Longest check in simulated seconds, and in real milliseconds */
const LONGEST = 120, PATIENCE = 120_000

export function check(project: Project, program: Program | null, steps: Check): { ok: true } | { ok: false; message: string } {
  const w = new World(project, program, { seed: 7 }), watch = createWatch(), started = performance.now(); let said = '', late = false
  const wait = (seconds: number) => {
    const end = w.cycle + Math.round(seconds * HZ)
    while (w.cycle < end && !w.stuck) {
      if (w.t > LONGEST || performance.now() - started > PATIENCE) { late = true; return }
      w.run(Math.min(end, w.cycle + LOOK * HZ)); const f = w.frame(); watch.add(f); said = (said + f.serial).slice(-20_000)
    }
  }
  const look = { state: watch.state, volts: (r: string) => watch.volts(w.nets.of(r)), control: (n: string) => w.controlOf(n), get said() { return said }, blinks: watch.blinks, joined: w.nets.joined }
  let looked = false
  for (const s of steps) {
    if ('set' in s) { for (const [name, value] of Object.entries(s.set)) { const i = name.indexOf('.'); w.control(name.slice(0, i), name.slice(i + 1), value) } if (!s.keep) { said = ''; watch.clear() } looked = false }
    else if ('send' in s) { said = ''; watch.clear(); wait(LOOK); w.serial(s.send + '\n'); looked = false }  // one look first, so that a light that goes on at once counts as a blink
    else if ('restart' in s) { w.reset(); said = ''; watch.clear(); looked = false }
    else if ('wait' in s) { wait(s.wait); looked = true }
    else {
      if (!looked) { wait(0.1); looked = true }
      let ok = test(s.expect, look)
      // A program may wipe a line and write it again in every round. One look can fall into that moment, so words get a few more.
      if ('like' in s.expect) for (let i = 0; i < 6 && !ok && !w.stuck && !late; i++) { wait(0.02); ok = test(s.expect, look) }
      if (!w.stuck && !late && !ok) return { ok: false, message: s.else }
    }
    if (w.stuck) return { ok: false, message: 'Banao cannot work out this circuit. Look for supplies that are joined to each other.' }
    if (late) return { ok: false, message: 'This took too long to check. Please try again.' }
  }
  return { ok: true }
}
