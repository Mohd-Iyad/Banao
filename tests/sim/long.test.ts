// A class leaves its circuit running for a long time. That must not change how fast the program goes.
// After 2^31 cycles, 2 minutes and 14 seconds, a blink of one second once became a blink of a fifth of a second.
import { AVRIOPort, CPU, portBConfig, portDConfig } from 'avr8js'
import { describe, expect, it } from 'vitest'
import { createCore } from '../../src/sim/board/core'
import { createTimers } from '../../src/sim/board/timer'
import { program } from './kit'

const HZ = 16e6
/** Seconds between the changes of pin 13, for a chip that has already been on for so many cycles */
function blinks(from: number, seconds: number): number[] {
  const flash = new Uint16Array(0x4000).fill(0xffff); new Uint8Array(flash.buffer).set(program('blink13').bytes)
  const cpu = new CPU(flash, 0x10000 - 0x100), b = new AVRIOPort(cpu, portBConfig), d = new AVRIOPort(cpu, portDConfig); cpu.SP = 0x8ff; cpu.cycles = from
  createTimers(cpu, b, d); const core = createCore(cpu), at: number[] = []; let was = 0
  b.addListener(v => { const on = v & 32; if (on !== was) { was = on; at.push(cpu.cycles) } })
  core.run(from + seconds * HZ); return at.slice(1).map((c, i) => +((c - at[i]) / HZ).toFixed(3))
}

describe('a chip that has been on for a long time', () => {
  for (const [name, from] of [['just started', 0], ['2 minutes 14 seconds', 2 ** 31 - 2.5 * HZ], ['4 minutes 28 seconds', 2 ** 32 - 2.5 * HZ], ['two hours', 7200 * HZ]] as const)
    it(`blinks once a second after ${name}`, () => { const b = blinks(from, 6); expect(b.length).toBeGreaterThanOrEqual(4); expect(new Set(b)).toEqual(new Set([1])) })
})
