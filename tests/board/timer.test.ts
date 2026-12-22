import { expect, test } from 'vitest'
import { AVRIOPort, CPU, portBConfig, portDConfig } from 'avr8js'
import { createCore } from '../../src/sim/board/core'
import { createTimers } from '../../src/sim/board/timer'
import { assemble } from './reference'

for (const name of ['tone', 'servo', 'millis', 'maths']) {
  test(`${name}: our timers match avr8js's to the cycle`, () => {
    const a = assemble(name, 'ours', 'ours'), b = assemble(name, 'ours', 'avr8js')
    a.run(20_000_000); b.run(20_000_000)
    expect(a.log.length).toBeGreaterThan(5)
    expect(a.log).toEqual(b.log)
  })
}

test('PWM: the same edges, except that fast PWM (pins 5 and 6) goes low one count later', () => {
  const a = assemble('pwm', 'ours', 'ours'), b = assemble('pwm', 'ours', 'avr8js')
  a.run(8_000_000); b.run(8_000_000)
  const edges = (log: string[], port: string, mask: number) => {
    const out: [number, boolean][] = []
    for (const line of log) {
      const [cycle, p, value] = line.split(' ')
      if (p === port && !!(+value & mask) !== (out.at(-1)?.[1] ?? false)) out.push([+cycle, !!(+value & mask)])
    }
    return out
  }
  for (const [port, bit] of [['D', 3], ['B', 1], ['B', 2], ['B', 3]] as const) {
    expect(edges(a.log, port, 1 << bit)).toEqual(edges(b.log, port, 1 << bit))
  }
  for (const bit of [5, 6]) {
    const theirs = edges(b.log, 'D', 1 << bit).map(([cycle, high]) => [high ? cycle : cycle + 64, high])
    expect(edges(a.log, 'D', 1 << bit)).toEqual(theirs)
  }
})

test('any mix of timer settings keeps counting inside its range', () => {
  let seed = 3
  const random = (n: number) => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return Math.floor((seed / 2 ** 32) * n) }
  // Flash full of NOPs, so only time passes
  const cpu = new CPU(new Uint16Array(0x4000), 0x10000 - 0x100)
  const b = new AVRIOPort(cpu, portBConfig), d = new AVRIOPort(cpu, portDConfig)
  createTimers(cpu, b, d)
  const core = createCore(cpu)
  for (let i = 0; i < 5000; i++) {
    const register = [0x44, 0x45, 0x46, 0x47, 0x48, 0x80, 0x81, 0x85, 0x84, 0x87, 0x86, 0x89, 0x88, 0x8b, 0x8a, 0xb0, 0xb1, 0xb2, 0xb3, 0xb4][random(20)]
    cpu.writeData(register, random(3) ? random(256) : [0, 1, 255][random(3)])
    core.run(cpu.cycles + random(3000))
    for (const count of [0x46, 0xb2, 0x84]) {
      const value = cpu.readData(count)
      expect(Number.isInteger(value) && value >= 0 && value <= 255).toBe(true)
    }
    expect(cpu.data[0x85]).toBeLessThanOrEqual(255)
  }
})
