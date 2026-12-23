// A small board that can be put together from avr8js's own parts or ours, to compare the two
import { AVRIOPort, AVRTimer, CPU, avrInstruction, portBConfig, portCConfig, portDConfig, timer0Config, timer1Config, timer2Config } from 'avr8js'
import { createCore } from '../../src/sim/board/core'
import { createTimers } from '../../src/sim/board/timer'
import { createUsart } from '../../src/sim/board/usart'
import { program } from './harness'

interface Event { cycles: number; callback(): void; next: Event | null }
interface Internals { nextClockEvent: Event | null; pendingInterrupts: { address: number; constant?: boolean }[] }

export function assemble(name: string, core: 'ours' | 'avr8js', timers: 'ours' | 'avr8js') {
  const flash = new Uint8Array(0x8000).fill(0xff)
  flash.set(program(name))
  const cpu = new CPU(new Uint16Array(flash.buffer), 0x10000 - 0x100)
  cpu.SP = 0x8ff
  const log: string[] = []
  const ports = [portBConfig, portCConfig, portDConfig].map((config, i) => {
    const port = new AVRIOPort(cpu, config)
    port.addListener((now, before) => { if (now !== before) log.push(`${cpu.cycles} ${'BCD'[i]} ${now}`) })
    return port
  })
  if (timers === 'ours') createTimers(cpu, ports[0], ports[2])
  else for (const config of [timer0Config, timer1Config, timer2Config]) new AVRTimer(cpu, config)
  const usart = createUsart(cpu, byte => log.push(`${cpu.cycles} serial ${byte}`), () => {})
  const { run } = core === 'ours' ? createCore(cpu) : { run: (until: number) => plainRun(cpu, until) }
  return { cpu, log, usart, run }
}

/** avr8js's instruction and tick, with the datasheet corrections listed in core.ts */
function plainRun(cpu: CPU, until: number): void {
  const inner = cpu as unknown as Internals
  let hold = false
  while (cpu.cycles < until) {
    if (cpu.interruptsEnabled && cpu.nextInterrupt >= 0 && !hold) {
      const interrupt = inner.pendingInterrupts[cpu.nextInterrupt], sp = cpu.SP
      cpu.data[sp] = cpu.pc & 0xff
      cpu.data[sp - 1] = cpu.pc >> 8
      cpu.SP = sp - 2
      cpu.data[95] &= 0x7f
      cpu.cycles += 4
      cpu.pc = interrupt.address
      if (!interrupt.constant) cpu.clearInterrupt(interrupt as Parameters<CPU['clearInterrupt']>[0])
    }
    const opcode = cpu.progMem[cpu.pc], off = !cpu.interruptsEnabled
    avrInstruction(cpu)
    hold = off && cpu.interruptsEnabled
    if ((opcode & 0xff00) === 0x9800) cpu.cycles++
    const now = cpu.cycles
    for (let e = inner.nextClockEvent; e && e.cycles <= now; e = inner.nextClockEvent) {
      inner.nextClockEvent = e.next
      cpu.cycles = e.cycles
      e.callback()
    }
    cpu.cycles = now
  }
}
