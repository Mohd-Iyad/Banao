import { CPU, avrInstruction } from 'avr8js'
import { describe, expect, test } from 'vitest'
import { createCore } from '../../src/sim/board/core'
import { assemble } from './reference'

const RAM = 0x10000 - 0x100
let seed = 1
const random = (n: number) => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return Math.floor((seed / 2 ** 32) * n) }

test('200,000 random instructions give the same result as avr8js', () => {
  const flash = new Uint16Array(0x4000)
  const plain = new CPU(flash, RAM)
  const start = 0x1000
  for (let round = 0; round < 400; round++) {
    const words = Array.from({ length: 500 }, () => random(0x10000))
    const ours = new CPU(flash, RAM)
    words.forEach((w, i) => { flash[start + i * 4] = w; flash[start + i * 4 + 1] = random(0x10000); flash[start + i * 4 + 2] = random(0x10000) })
    ours.data.set(plain.data)
    const core = createCore(ours)
    words.forEach((w, i) => {
      // Not on an ATmega328P (ELPM, EIJMP, EICALL, LAC, LAS, LAT, XCH), or needs a watchdog
      if ([0x9419, 0x9519, 0x95d8, 0x95a8].includes(w) || [0x9006, 0x9007, 0x9204, 0x9205, 0x9206, 0x9207].includes(w & 0xfe0f)) return
      // The datasheet leaves loading half a pointer while moving it, like "ld r26, X+", undefined
      const pointer = { 1: 30, 2: 30, 5: 30, 9: 28, 10: 28, 13: 26, 14: 26 }[w & 15]
      if ((w & 0xfe00) === 0x9000 && ((w >> 4) & 30) === pointer) return
      for (let r = 0; r < 32; r++) plain.data[r] = random(4) ? random(256) : [0, 1, 127, 128, 255][random(5)]
      // avr8js does not wrap addresses that leave the 64 KB range
      for (const r of [26, 28, 30]) { plain.data[r] |= 1; plain.data[r + 1] &= 0x7f }
      plain.data[95] = random(256)
      plain.SP = 0x200 + random(0x600)
      ours.data.set(plain.data.subarray(0, 0x100))
      ours.pc = plain.pc = start + i * 4
      ours.cycles = plain.cycles = 0
      const before = plain.data.slice(0, 32)
      avrInstruction(plain)
      core.run(1)
      if ((w & 0xff00) === 0x9800) plain.cycles++ // CBI
      let ignore = 0x20 // half-carry: avr8js looks at the wrong bit
      if ((w & 0xfe0f) === 0x9401 && before[(w >> 4) & 31] === 0x80) ignore |= 0x18 // NEG of -128 overflows
      if ((w & 0xff88) === 0x0388) ignore |= 0x02 // FMULSU
      const d = before[(w >> 4) & 31], r = before[(w & 15) | ((w >> 5) & 16)]
      const borrowed = (w & 0xfc00) === 0x0800 || (w & 0xfc00) === 0x0400 ? d - r : (w & 0xf000) === 0x4000 ? before[((w >> 4) & 15) + 16] - ((w & 15) | ((w >> 4) & 0xf0)) : 0
      if (borrowed === -255) ignore |= 0x02 // SBC, SBCI, CPC: 0 - 255 - 1 is zero in 8 bits
      const name = `opcode ${w.toString(16)}`
      expect(ours.pc, name).toBe(plain.pc)
      expect(ours.cycles, name).toBe(plain.cycles)
      if (((ours.data[95] ^ plain.data[95]) & ~ignore) !== 0) expect.fail(`${name}: flags ${ours.data[95].toString(2)}, avr8js ${plain.data[95].toString(2)}`)
      plain.data[95] = ours.data[95]
      for (let at = 0; at < 0x100; at++) if (ours.data[at] !== plain.data[at]) expect.fail(`${name}: address ${at} is ${ours.data[at]}, avr8js ${plain.data[at]}`)
    })
    if (Buffer.compare(ours.data, plain.data) !== 0) expect.fail(`memory differs in round ${round}`)
  }
})

describe('whole sketches do the same things at the same cycles as on avr8js instructions', () => {
  for (const name of ['maths', 'print', 'servo', 'tone', 'fastpins']) {
    test(name, () => {
      const a = assemble(name, 'ours', 'ours'), b = assemble(name, 'avr8js', 'ours')
      for (let to = 0; to < 4_000_000; to += 7919) { a.run(to); b.run(to) }
      expect(a.log.length).toBeGreaterThan(0)
      expect(a.log).toEqual(b.log)
      expect(a.cpu.cycles).toBe(b.cpu.cycles)
      expect(a.cpu.pc).toBe(b.cpu.pc)
      expect(a.cpu.SP).toBe(b.cpu.SP)
      // Above 0x700 is the stack, where avr8js leaves wrong half-carry flags
      expect(Buffer.compare(a.cpu.data.subarray(0x100, 0x700), b.cpu.data.subarray(0x100, 0x700))).toBe(0)
    })
  }
})
