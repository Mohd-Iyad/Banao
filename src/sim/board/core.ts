// Runs AVR instructions for an avr8js CPU. Each flash word is decoded once, and nothing is checked between
// instructions until the next clock event, so it is several times faster than avrInstruction + cpu.tick.
// Results are the same (tests/board/core.test.ts) except where avr8js differs from the ATmega328P datasheet:
// CBI takes 2 cycles, entering an interrupt takes 4, one instruction runs after SEI and RETI before the next
// interrupt, and four rare flag mistakes are gone (half-carry, NEG of -128, FMULSU, and Z after 0 - 255 - 1).
// A chip with more than 128 KB for programs (the ATmega2560) keeps 3 bytes for each way back, one cycle longer.
import type { CPU } from 'avr8js'

/** Clock events and interrupts are private in avr8js's types */
interface ClockEvent { cycles: number; callback: () => void; next: ClockEvent | null }
interface Interrupt { address: number; constant?: boolean }
interface Internals { nextClockEvent: ClockEvent | null; clockEventPool: ClockEvent[]; pendingInterrupts: (Interrupt | null)[] }

export interface Core {
  /** Run until this cycle, passing it by at most one instruction (or one interrupt entry) */
  run(until: number): void
  /** Return from run() after the current instruction. Only meant for use inside a hook or a clock event. */
  stop(): void
}

const SPL = 93, SPH = 94, SREG = 95, RAMPZ = 91, EIND = 92

const enum Op {
  Nop, Add, Adc, Adiw, Sub, Subi, Sbc, Sbci, Sbiw, And, Andi, Or, Ori, Eor, Com, Neg, Inc, Dec, Asr, Lsr, Ror, Swap,
  Mul, Muls, Mulsu, Fmul, Fmuls, Fmulsu, Cp, Cpc, Cpi, Cpse, Sbrc, Sbrs, Sbic, Sbis, Brbs, Brbc,
  Rjmp, Jmp, Ijmp, Rcall, Call, Icall, Ret, Reti, Mov, Movw, Ldi, Lds, Ldx, LdxInc, LdxDec, LddY, LdyInc, LdyDec, LddZ, LdzInc, LdzDec,
  Sts, Stx, StxInc, StxDec, StdY, StyInc, StyDec, StdZ, StzInc, StzDec, Lpm, LpmInc, In, Out, Push, Pop, Sbi, Cbi, Bset, Bclr, Bst, Bld, Wdr,
  /** Only on the big chip: jumps and reads past the first 128 KB and 64 KB */
  Eijmp, Eicall, Elpm, ElpmInc,
  /** One past the end of flash: go on from the start */
  Wrap,
}

const isTwoWords = (w: number) => (w & 0xfe0f) === 0x9000 || (w & 0xfe0f) === 0x9200 || (w & 0xfe0c) === 0x940c

interface Decoded { ops: Uint8Array; as: Uint8Array; bs: Uint16Array | Uint32Array }

function decode(flash: Uint16Array): Decoded {
  const FLASH_WORDS = flash.length, PC_MASK = FLASH_WORDS - 1
  const ops = new Uint8Array(FLASH_WORDS + 2), as = new Uint8Array(FLASH_WORDS + 2), bs = FLASH_WORDS > 0x10000 ? new Uint32Array(FLASH_WORDS + 2) : new Uint16Array(FLASH_WORDS + 2)
  ops[FLASH_WORDS] = ops[FLASH_WORDS + 1] = Op.Wrap
  for (let pc = 0; pc < FLASH_WORDS; pc++) {
    const w = flash[pc], next = flash[(pc + 1) & PC_MASK]
    const d = (w >> 4) & 31, r = (w & 15) | ((w >> 5) & 16), hi = ((w >> 4) & 15) + 16, k = (w & 15) | ((w >> 4) & 0xf0)
    const bit = 1 << (w & 7), skip = (isTwoWords(next) ? 2 : 1) << 8, io = ((w >> 3) & 31) + 32, far = (next | ((w >> 3) & 0x3e | w & 1) << 16) & PC_MASK
    const q = (w & 7) | ((w >> 7) & 0x18) | ((w >> 8) & 0x20)
    const set = (op: Op, a = 0, b = 0) => { ops[pc] = op; as[pc] = a; bs[pc] = b }
    switch (w >> 12) {
      case 0x0:
        if ((w & 0xfc00) === 0x0c00) set(Op.Add, d, r)
        else if ((w & 0xfc00) === 0x0800) set(Op.Sbc, d, r)
        else if ((w & 0xfc00) === 0x0400) set(Op.Cpc, d, r)
        else if ((w & 0xff00) === 0x0100) set(Op.Movw, ((w >> 4) & 15) * 2, (w & 15) * 2)
        else if ((w & 0xff00) === 0x0200) set(Op.Muls, hi, (w & 15) + 16)
        else if ((w & 0xff00) === 0x0300) set([Op.Mulsu, Op.Fmul, Op.Fmuls, Op.Fmulsu][((w >> 6) & 2) | ((w >> 3) & 1)], ((w >> 4) & 7) + 16, (w & 7) + 16)
        break
      case 0x1: set([Op.Cpse, Op.Cp, Op.Sub, Op.Adc][(w >> 10) & 3], d, (w & 0xc00) === 0 ? r | skip : r); break
      case 0x2: set([Op.And, Op.Eor, Op.Or, Op.Mov][(w >> 10) & 3], d, r); break
      case 0x3: set(Op.Cpi, hi, k); break
      case 0x4: set(Op.Sbci, hi, k); break
      case 0x5: set(Op.Subi, hi, k); break
      case 0x6: set(Op.Ori, hi, k); break
      case 0x7: set(Op.Andi, hi, k); break
      case 0x8: case 0xa:
        if (w & 0x200) set(w & 8 ? Op.StdY : Op.StdZ, d, q)
        else set(w & 8 ? Op.LddY : Op.LddZ, d, q)
        break
      case 0x9:
        if ((w & 0xfc00) === 0x9000) {
          const store = (w & 0x200) !== 0
          switch (w & 15) {
            case 0x0: set(store ? Op.Sts : Op.Lds, d, next); break
            case 0x1: set(store ? Op.StzInc : Op.LdzInc, d); break
            case 0x2: set(store ? Op.StzDec : Op.LdzDec, d); break
            case 0x4: if (!store) set(Op.Lpm, d); break
            case 0x5: if (!store) set(Op.LpmInc, d); break
            case 0x6: if (!store) set(Op.Elpm, d); break
            case 0x7: if (!store) set(Op.ElpmInc, d); break
            case 0x9: set(store ? Op.StyInc : Op.LdyInc, d); break
            case 0xa: set(store ? Op.StyDec : Op.LdyDec, d); break
            case 0xc: set(store ? Op.Stx : Op.Ldx, d); break
            case 0xd: set(store ? Op.StxInc : Op.LdxInc, d); break
            case 0xe: set(store ? Op.StxDec : Op.LdxDec, d); break
            case 0xf: set(store ? Op.Push : Op.Pop, d); break
          }
        } else if ((w & 0xfe00) === 0x9400) {
          if ((w & 0xfe0e) === 0x940c) set(Op.Jmp, 0, far)
          else if ((w & 0xfe0e) === 0x940e) set(Op.Call, 0, far)
          else if ((w & 0xff8f) === 0x9408) set(Op.Bset, 1 << ((w >> 4) & 7))
          else if ((w & 0xff8f) === 0x9488) set(Op.Bclr, 1 << ((w >> 4) & 7))
          else if (w === 0x9409) set(Op.Ijmp)
          else if (w === 0x9509) set(Op.Icall)
          else if (w === 0x9419) set(Op.Eijmp)
          else if (w === 0x9519) set(Op.Eicall)
          else if (w === 0x95d8) set(Op.Elpm, 0)
          else if (w === 0x9508) set(Op.Ret)
          else if (w === 0x9518) set(Op.Reti)
          else if (w === 0x95a8) set(Op.Wdr)
          else if (w === 0x95c8) set(Op.Lpm, 0)
          else switch (w & 15) {
            case 0x0: set(Op.Com, d); break
            case 0x1: set(Op.Neg, d); break
            case 0x2: set(Op.Swap, d); break
            case 0x3: set(Op.Inc, d); break
            case 0x5: set(Op.Asr, d); break
            case 0x6: set(Op.Lsr, d); break
            case 0x7: set(Op.Ror, d); break
            case 0xa: set(Op.Dec, d); break
          }
        } else if ((w & 0xfe00) === 0x9600) set(w & 0x100 ? Op.Sbiw : Op.Adiw, ((w >> 4) & 3) * 2 + 24, (w & 15) | ((w >> 2) & 0x30))
        else if ((w & 0xfc00) === 0x9800) {
          const kind = (w >> 8) & 3
          set([Op.Cbi, Op.Sbic, Op.Sbi, Op.Sbis][kind], io, kind & 1 ? bit | skip : bit)
        } else set(Op.Mul, d, r)
        break
      case 0xb: set(w & 0x800 ? Op.Out : Op.In, d, ((w & 15) | ((w >> 5) & 0x30)) + 32); break
      case 0xc: case 0xd: set(w & 0x1000 ? Op.Rcall : Op.Rjmp, 0, (pc + 1 + ((w << 20) >> 20)) & PC_MASK); break
      case 0xe: set(Op.Ldi, hi, k); break
      case 0xf:
        if (!(w & 0x800)) set(w & 0x400 ? Op.Brbc : Op.Brbs, bit, (pc + 1 + ((w << 22) >> 25)) & PC_MASK)
        else if (!(w & 8)) set([Op.Bld, Op.Bst, Op.Sbrc, Op.Sbrs][(w >> 9) & 3], d, w & 0x400 ? bit | skip : bit)
        break
    }
  }
  return { ops, as, bs }
}

/** Flags S, V, N, Z, C and H after d + r (+ carry) = R */
function added(d: number, r: number, R: number, old: number): number {
  const carry = (d & r) | ((d | r) & ~R), n = R >> 7, v = ((d ^ R) & (r ^ R)) >> 7
  return (old & 0xc0) | ((carry >> 7) & 1) | (R === 0 ? 2 : 0) | (n << 2) | (v << 3) | ((n ^ v) << 4) | ((carry & 8) << 2)
}
/** Flags after d - r (- borrow) = R; `z` is the Z flag to set when R is zero */
function subtracted(d: number, r: number, R: number, old: number, z: number): number {
  const borrow = (~d & r) | ((~d | r) & R), n = R >> 7, v = ((d ^ r) & (d ^ R)) >> 7
  return (old & 0xc0) | ((borrow >> 7) & 1) | (R === 0 ? z : 0) | (n << 2) | (v << 3) | ((n ^ v) << 4) | ((borrow & 8) << 2)
}
/** Flags after a logic operation, INC or DEC, with overflow `v` */
function logic(R: number, old: number, v = 0): number {
  const n = R >> 7
  return (old & 0xe1) | (R === 0 ? 2 : 0) | (n << 2) | (v << 3) | ((n ^ v) << 4)
}
function shifted(R: number, c: number, old: number): number {
  const n = R >> 7, v = n ^ c
  return (old & 0xe0) | c | (R === 0 ? 2 : 0) | (n << 2) | (v << 3) | (c << 4)
}

/** The CPU must have 64 KB of data memory, so that a wild pointer never leaves the array. `firstRam`: where its registers end. */
/** Bytes between what the program keeps and what it is busy with. The address where the first ends stands at `heap`, 0 if it keeps nothing. */
export const roomOf = ({ data }: CPU, heap: number): number | null => { const top = data[heap] | data[heap + 1] << 8; return top ? (data[SPL] | data[SPH] << 8) - top : null }

/** `memory`: where the variables of the program end, and what to do when the work of the program runs over them */
export function createCore(cpu: CPU, firstRam = 0x100, memory?: { end: number; full(): void }): Core {
  const inner = cpu as unknown as Internals
  const { data, readHooks, writeHooks, progBytes } = cpu
  const { ops, as, bs } = decode(cpu.progMem), FLASH_WORDS = cpu.progMem.length, PC_MASK = FLASH_WORDS - 1, LAST_BYTE = Math.min(0xffff, FLASH_WORDS * 2 - 1), FAR_BYTE = FLASH_WORDS * 2 - 1
  const wide = FLASH_WORDS > 0x10000, more = wide ? 1 : 0, FIRST_RAM = firstRam
  let stopped = false, END = memory?.end ?? 0
  /** One instruction still has to run before the next interrupt */
  let hold = false
  /** When the next clock event was due as the current burst began */
  let eventAt = Infinity

  /** Every clock event sees cpu.cycles at its own exact time, not at the end of the instruction */
  function runEvents() {
    const now = cpu.cycles
    for (let e = inner.nextClockEvent; e && e.cycles <= now; e = inner.nextClockEvent) {
      const { callback } = e
      inner.nextClockEvent = e.next
      cpu.cycles = e.cycles
      if (inner.clockEventPool.length < 10) inner.clockEventPool.push(e)
      callback()
    }
    cpu.cycles = now
  }

  function enterInterrupt() {
    const interrupt = inner.pendingInterrupts[cpu.nextInterrupt]!
    const sp = data[SPL] | (data[SPH] << 8)
    data[sp] = cpu.pc & 0xff
    data[(sp - 1) & 0xffff] = cpu.pc >> 8
    if (wide) data[(sp - 2) & 0xffff] = cpu.pc >> 16
    setSp(sp - 2 - more)
    data[SREG] &= 0x7f
    cpu.cycles += 4 + more
    cpu.pc = interrupt.address
    if (!interrupt.constant) cpu.clearInterrupt(interrupt as Parameters<CPU['clearInterrupt']>[0])
  }

  const setSp = (sp: number) => { data[SPL] = sp & 0xff; data[SPH] = (sp >> 8) & 0xff }
  const readIo = (addr: number) => { const hook = addr >= 32 ? readHooks[addr] : undefined; return hook ? hook(addr) : data[addr] }

  const nextEventAt = () => { const event = inner.nextClockEvent; return event ? event.cycles : Infinity }
  const interrupted = () => cpu.nextInterrupt >= 0 && (data[SREG] & 0x80) !== 0
  /** True if a hook changed nothing that the burst has to stop for */
  const undisturbed = () => !stopped && !interrupted() && nextEventAt() === eventAt

  /** Runs plain instructions until `n` cycles are used or something may have changed outside the CPU */
  function burst(n: number) {
    const end = cpu.cycles + n
    let pc = cpu.pc
    do {
      const i = pc++
      const a = as[i], b = bs[i]
      // Loads and stores set these and share the code below the switch
      let addr = 0, value = 0, kind = 0
      switch (ops[i]) {
        case Op.Nop: n--; break
        case Op.Add: { const d = data[a], r = data[b], R = (d + r) & 255; data[a] = R; data[SREG] = added(d, r, R, data[SREG]); n--; break }
        case Op.Adc: { const d = data[a], r = data[b], s = data[SREG], R = (d + r + (s & 1)) & 255; data[a] = R; data[SREG] = added(d, r, R, s); n--; break }
        case Op.Adiw: {
          const d = data[a] | (data[a + 1] << 8), R = (d + b) & 0xffff, neg = R >> 15, v = (~d & R & 0x8000) >> 15
          data[a] = R & 255; data[a + 1] = R >> 8
          data[SREG] = (data[SREG] & 0xe0) | ((~R & d & 0x8000) >> 15) | (R === 0 ? 2 : 0) | (neg << 2) | (v << 3) | ((neg ^ v) << 4); n -= 2; break
        }
        case Op.Sbiw: {
          const d = data[a] | (data[a + 1] << 8), R = (d - b) & 0xffff, neg = R >> 15, v = (d & ~R & 0x8000) >> 15
          data[a] = R & 255; data[a + 1] = R >> 8
          data[SREG] = (data[SREG] & 0xe0) | ((R & ~d & 0x8000) >> 15) | (R === 0 ? 2 : 0) | (neg << 2) | (v << 3) | ((neg ^ v) << 4); n -= 2; break
        }
        case Op.Sub: { const d = data[a], r = data[b], R = (d - r) & 255; data[a] = R; data[SREG] = subtracted(d, r, R, data[SREG], 2); n--; break }
        case Op.Subi: { const d = data[a], R = (d - b) & 255; data[a] = R; data[SREG] = subtracted(d, b, R, data[SREG], 2); n--; break }
        case Op.Sbc: { const d = data[a], r = data[b], s = data[SREG], R = (d - r - (s & 1)) & 255; data[a] = R; data[SREG] = subtracted(d, r, R, s, s & 2); n--; break }
        case Op.Sbci: { const d = data[a], s = data[SREG], R = (d - b - (s & 1)) & 255; data[a] = R; data[SREG] = subtracted(d, b, R, s, s & 2); n--; break }
        case Op.Cp: { const d = data[a], r = data[b]; data[SREG] = subtracted(d, r, (d - r) & 255, data[SREG], 2); n--; break }
        case Op.Cpc: { const d = data[a], r = data[b], s = data[SREG]; data[SREG] = subtracted(d, r, (d - r - (s & 1)) & 255, s, s & 2); n--; break }
        case Op.Cpi: { const d = data[a]; data[SREG] = subtracted(d, b, (d - b) & 255, data[SREG], 2); n--; break }
        case Op.And: { const R = data[a] & data[b]; data[a] = R; data[SREG] = logic(R, data[SREG]); n--; break }
        case Op.Andi: { const R = data[a] & b; data[a] = R; data[SREG] = logic(R, data[SREG]); n--; break }
        case Op.Or: { const R = data[a] | data[b]; data[a] = R; data[SREG] = logic(R, data[SREG]); n--; break }
        case Op.Ori: { const R = data[a] | b; data[a] = R; data[SREG] = logic(R, data[SREG]); n--; break }
        case Op.Eor: { const R = data[a] ^ data[b]; data[a] = R; data[SREG] = logic(R, data[SREG]); n--; break }
        case Op.Com: { const R = 255 - data[a]; data[a] = R; data[SREG] = logic(R, data[SREG]) | 1; n--; break }
        case Op.Neg: { const d = data[a], R = -d & 255; data[a] = R; data[SREG] = subtracted(0, d, R, data[SREG], 2); n--; break }
        case Op.Inc: { const R = (data[a] + 1) & 255; data[a] = R; data[SREG] = logic(R, data[SREG], R === 128 ? 1 : 0); n--; break }
        case Op.Dec: { const R = (data[a] - 1) & 255; data[a] = R; data[SREG] = logic(R, data[SREG], R === 127 ? 1 : 0); n--; break }
        case Op.Asr: { const d = data[a], R = (d >> 1) | (d & 128); data[a] = R; data[SREG] = shifted(R, d & 1, data[SREG]); n--; break }
        case Op.Lsr: { const d = data[a], R = d >> 1; data[a] = R; data[SREG] = shifted(R, d & 1, data[SREG]); n--; break }
        case Op.Ror: { const d = data[a], s = data[SREG], R = (d >> 1) | ((s & 1) << 7); data[a] = R; data[SREG] = shifted(R, d & 1, s); n--; break }
        case Op.Swap: { const d = data[a]; data[a] = (d << 4) | (d >> 4); n--; break }
        case Op.Mul: product(data[a] * data[b], 0); n -= 2; break
        case Op.Muls: product(signed(data[a]) * signed(data[b]), 0); n -= 2; break
        case Op.Mulsu: product(signed(data[a]) * data[b], 0); n -= 2; break
        case Op.Fmul: product(data[a] * data[b], 1); n -= 2; break
        case Op.Fmuls: product(signed(data[a]) * signed(data[b]), 1); n -= 2; break
        case Op.Fmulsu: product(signed(data[a]) * data[b], 1); n -= 2; break
        case Op.Cpse: n--; if (data[a] === data[b & 255]) { const size = b >> 8; pc += size; n -= size } break
        case Op.Sbrc: n--; if (!(data[a] & b)) { const size = b >> 8; pc += size; n -= size } break
        case Op.Sbrs: n--; if (data[a] & b & 255) { const size = b >> 8; pc += size; n -= size } break
        case Op.Sbic: n--; if (!(readIo(a) & b)) { const size = b >> 8; pc += size; n -= size } break
        case Op.Sbis: n--; if (readIo(a) & b & 255) { const size = b >> 8; pc += size; n -= size } break
        case Op.Brbs: n--; if (data[SREG] & a) { pc = b; n-- } break
        case Op.Brbc: n--; if (!(data[SREG] & a)) { pc = b; n-- } break
        case Op.Rjmp: pc = b; n -= 2; break
        case Op.Jmp: pc = b; n -= 3; break
        case Op.Ijmp: pc = (data[30] | (data[31] << 8)) & PC_MASK; n -= 2; break
        case Op.Rcall: call(pc); pc = b; n -= 3 + more; break
        case Op.Call: call(pc + 1); pc = b; n -= 4 + more; break
        case Op.Icall: call(pc); pc = (data[30] | (data[31] << 8)) & PC_MASK; n -= 3 + more; break
        case Op.Eijmp: pc = (data[30] | (data[31] << 8) | (data[EIND] << 16)) & PC_MASK; n -= 2; break
        case Op.Eicall: call(pc); pc = (data[30] | (data[31] << 8) | (data[EIND] << 16)) & PC_MASK; n -= 4; break
        case Op.Ret: pc = back(); n -= 4 + more; break
        case Op.Reti: {
          pc = back(); n -= 4 + more
          data[SREG] |= 0x80
          if (cpu.nextInterrupt < 0) break
          hold = true; cpu.pc = pc; cpu.cycles = end - n; return
        }
        case Op.Mov: data[a] = data[b]; n--; break
        case Op.Movw: data[a] = data[b]; data[a + 1] = data[b + 1]; n--; break
        case Op.Ldi: data[a] = b; n--; break
        case Op.Lpm: data[a] = progBytes[(data[30] | (data[31] << 8)) & LAST_BYTE]; n -= 3; break
        case Op.LpmInc: { const z = data[30] | (data[31] << 8); data[a] = progBytes[z & LAST_BYTE]; data[30] = z + 1; data[31] = (z + 1) >> 8; n -= 3; break }
        case Op.Elpm: data[a] = progBytes[(data[30] | (data[31] << 8) | (data[RAMPZ] << 16)) & FAR_BYTE]; n -= 3; break
        case Op.ElpmInc: { const z = data[30] | (data[31] << 8) | (data[RAMPZ] << 16); data[a] = progBytes[z & FAR_BYTE]; data[30] = z + 1; data[31] = (z + 1) >> 8; data[RAMPZ] = (z + 1) >> 16; n -= 3; break }
        case Op.Push: { const sp = data[SPL] | (data[SPH] << 8); data[sp] = data[a]; setSp(sp - 1); n -= 2; break }
        case Op.Pop: { const sp = (data[SPL] | (data[SPH] << 8)) + 1; setSp(sp); data[a] = data[sp & 0xffff]; n -= 2; break }
        case Op.Bclr: data[SREG] &= ~a; n--; break
        case Op.Bset: { const off = a === 0x80 && !(data[SREG] & 0x80); data[SREG] |= a; n--; if (off) { hold = true; cpu.pc = pc; cpu.cycles = end - n; return } break }
        case Op.Bst: data[SREG] = (data[SREG] & 0xbf) | (data[a] & b ? 0x40 : 0); n--; break
        case Op.Bld: data[a] = data[SREG] & 0x40 ? data[a] | b : data[a] & ~b; n--; break
        case Op.Lds: pc++; addr = b; kind = 1; break
        case Op.Ldx: addr = data[26] | (data[27] << 8); kind = 1; break
        case Op.LdxInc: addr = data[26] | (data[27] << 8); data[26] = addr + 1; data[27] = (addr + 1) >> 8; kind = 1; break
        case Op.LdxDec: addr = ((data[26] | (data[27] << 8)) - 1) & 0xffff; data[26] = addr; data[27] = addr >> 8; kind = 1; break
        case Op.LddY: addr = ((data[28] | (data[29] << 8)) + b) & 0xffff; kind = 1; break
        case Op.LdyInc: addr = data[28] | (data[29] << 8); data[28] = addr + 1; data[29] = (addr + 1) >> 8; kind = 1; break
        case Op.LdyDec: addr = ((data[28] | (data[29] << 8)) - 1) & 0xffff; data[28] = addr; data[29] = addr >> 8; kind = 1; break
        case Op.LddZ: addr = ((data[30] | (data[31] << 8)) + b) & 0xffff; kind = 1; break
        case Op.LdzInc: addr = data[30] | (data[31] << 8); data[30] = addr + 1; data[31] = (addr + 1) >> 8; kind = 1; break
        case Op.LdzDec: addr = ((data[30] | (data[31] << 8)) - 1) & 0xffff; data[30] = addr; data[31] = addr >> 8; kind = 1; break
        case Op.Sts: pc++; addr = b; value = data[a]; kind = 2; break
        case Op.Stx: addr = data[26] | (data[27] << 8); value = data[a]; kind = 2; break
        case Op.StxInc: addr = data[26] | (data[27] << 8); value = data[a]; data[26] = addr + 1; data[27] = (addr + 1) >> 8; kind = 2; break
        case Op.StxDec: addr = ((data[26] | (data[27] << 8)) - 1) & 0xffff; value = data[a]; data[26] = addr; data[27] = addr >> 8; kind = 2; break
        case Op.StdY: addr = ((data[28] | (data[29] << 8)) + b) & 0xffff; value = data[a]; kind = 2; break
        case Op.StyInc: addr = data[28] | (data[29] << 8); value = data[a]; data[28] = addr + 1; data[29] = (addr + 1) >> 8; kind = 2; break
        case Op.StyDec: addr = ((data[28] | (data[29] << 8)) - 1) & 0xffff; value = data[a]; data[28] = addr; data[29] = addr >> 8; kind = 2; break
        case Op.StdZ: addr = ((data[30] | (data[31] << 8)) + b) & 0xffff; value = data[a]; kind = 2; break
        case Op.StzInc: addr = data[30] | (data[31] << 8); value = data[a]; data[30] = addr + 1; data[31] = (addr + 1) >> 8; kind = 2; break
        case Op.StzDec: addr = ((data[30] | (data[31] << 8)) - 1) & 0xffff; value = data[a]; data[30] = addr; data[31] = addr >> 8; kind = 2; break
        case Op.In:
          if (!readHooks[b]) { data[a] = data[b]; n--; break }
          cpu.pc = i; cpu.cycles = end - n
          data[a] = readHooks[b](b)
          cpu.cycles++; cpu.pc = pc
          if (undisturbed()) { n = end - cpu.cycles; break }
          return
        case Op.Out:
          if (!writeHooks[b]) {
            const off = b === SREG && !(data[SREG] & 0x80)
            data[b] = data[a]; n--
            if (!off || !(data[SREG] & 0x80)) break
            // Compiled code counts on this pause: it writes SREG between the two halves of the stack pointer.
            // Always stop here, because a clock event may be due before the next instruction.
            hold = true; cpu.pc = pc; cpu.cycles = end - n; return
          }
          cpu.pc = i; cpu.cycles = end - n
          cpu.writeData(b, data[a])
          cpu.cycles++; cpu.pc = pc
          if (undisturbed()) { n = end - cpu.cycles; break }
          return
        case Op.Sbi: case Op.Cbi:
          cpu.pc = i; cpu.cycles = end - n
          value = readIo(a)
          cpu.writeData(a, ops[i] === Op.Sbi ? value | b : value & ~b, b)
          cpu.cycles += 2; cpu.pc = pc
          if (undisturbed()) { n = end - cpu.cycles; break }
          return
        case Op.Wdr:
          cpu.cycles = end - n
          cpu.onWatchdogReset()
          cpu.cycles++; cpu.pc = pc; return
        case Op.Wrap: pc = i - FLASH_WORDS; break
      }
      if (kind === 0) continue
      if (addr >= FIRST_RAM) {
        if (kind === 1) data[a] = data[addr]; else data[addr] = value
        n -= 2
      } else if (kind === 1) {
        if (addr < 32 || !readHooks[addr]) { data[a] = data[addr]; n -= 2; continue }
        cpu.pc = i; cpu.cycles = end - n + 1
        data[a] = readHooks[addr](addr)
        cpu.cycles++; cpu.pc = pc
        if (!undisturbed()) return
        n = end - cpu.cycles
      } else {
        if (addr !== SREG && !writeHooks[addr]) { data[addr] = value; n -= 2; continue }
        cpu.pc = i; cpu.cycles = end - n
        if (addr === SREG && !(data[SREG] & 0x80) && value & 0x80) hold = true
        cpu.writeData(addr, value)
        cpu.cycles += 2; cpu.pc = pc
        if (!undisturbed()) return
        n = end - cpu.cycles
      }
    } while (n > 0)
    cpu.pc = pc
    cpu.cycles = end - n
  }

  const signed = (v: number) => (v << 24) >> 24
  function product(p: number, shift: number) {
    const R = (p << shift) & 0xffff
    data[0] = R & 255; data[1] = R >> 8
    data[SREG] = (data[SREG] & 0xfc) | (R === 0 ? 2 : 0) | ((p >> 15) & 1)
  }
  function call(back: number) {
    const sp = data[SPL] | (data[SPH] << 8)
    data[sp] = back & 255
    data[(sp - 1) & 0xffff] = back >> 8
    if (wide) data[(sp - 2) & 0xffff] = back >> 16
    setSp(sp - 2 - more)
    if (sp < END) { END = 0; memory!.full() } // once is enough
  }
  /** Where the last call came from */
  function back(): number {
    const sp = (data[SPL] | (data[SPH] << 8)) + 2 + more; setSp(sp)
    return ((wide ? data[(sp - 2) & 0xffff] << 16 : 0) | (data[(sp - 1) & 0xffff] << 8) | data[sp & 0xffff]) & PC_MASK
  }

  return {
    stop() { stopped = true },
    run(until) {
      stopped = false
      while (cpu.cycles < until && !stopped) {
        let most = until
        if (interrupted()) {
          // Exactly one more instruction. A target in the past would be a large negative number, which turns into a large
          // positive one below, after 2^31 cycles
          if (hold) most = cpu.cycles
          else enterInterrupt()
        }
        hold = false
        eventAt = nextEventAt()
        if (eventAt < most) most = eventAt
        burst(Math.min(most - cpu.cycles, 0x3fffffff) | 0)
        runEvents()
      }
    },
  }
}
