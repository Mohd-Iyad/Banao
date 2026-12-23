// After interrupts are switched on, a real chip always runs one more instruction before an interrupt.
// Every C function with a big local list needs this: it switches interrupts back on halfway through moving the stack.
import { CPU } from 'avr8js'
import { describe, expect, it } from 'vitest'
import { createCore } from '../../src/sim/board/core'

const VECTOR = 4, START = 0x100
const WAYS: [string, number[]][] = [
  ['SEI', [0x9478]],
  ['OUT to SREG', [0xbf0f]],
  ['STS to SREG', [0x9300, 0x5f]],
  ['RETI', [0x9518]],
]
describe('one instruction runs before a waiting interrupt', () => {
  for (const [name, code] of WAYS) for (const burst of [1, 1000]) it(`${name}, ${burst === 1 ? 'step by step' : 'in one go'}`, () => {
    const cpu = new CPU(new Uint16Array(0x4000), 0x800)
    const after = name === 'RETI' ? 0x200 : START + code.length
    cpu.progMem.set(code, START)
    cpu.progMem.set([0x9513, 0x9513, 0x9513, 0xcfff], after) // inc r17, three times, then stay
    cpu.progMem.set([0x2f21, 0xcfff], VECTOR) // the interrupt copies r17 to r18, then stays
    cpu.SP = 0x700; cpu.data[0x701] = after >> 8; cpu.data[0x702] = after & 0xff
    cpu.data[16] = 0x80; cpu.pc = START
    cpu.data[0x6e] = 1
    cpu.queueInterrupt({ address: VECTOR, flagRegister: 0x35, flagMask: 1, enableRegister: 0x6e, enableMask: 1 })
    const { run } = createCore(cpu)
    while (cpu.cycles < 60) run(cpu.cycles + burst)
    expect(cpu.data[18]).toBe(1)
  })
})
