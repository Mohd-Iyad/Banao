// Timers 0, 1 and 2 of the ATmega328P, and timers 0 to 5 of the ATmega2560, whose 16-bit ones have a third output. avr8js has timers, but they wake up on every count; these work out the
// next count where something happens and sleep until then. They also differ in what the datasheet says:
// fast PWM stays high for value + 1 counts (avr8js: value), writing TIFR clears only the bits written,
// and a counter that is already past its top runs on to its maximum.
import { portBConfig, portDConfig, timer0Config, timer1Config, timer2Config, type AVRIOPort, type CPU } from 'avr8js'

/** avr8js's PinOverrideMode, which it does not export */
const NONE = 0, FOLLOW_PORT = 1, HIGH = 2, LOW = 3, TOGGLE = 4

type Shape = 'normal' | 'ctc' | 'fast' | 'phase'
interface Mode {
  shape: Shape
  top: number | 'ocrA' | 'icr'
  /** When a new compare value starts to count */
  load: 'now' | 'top' | 'bottom'
}
const mode = (shape: Shape, top: Mode['top'], load: Mode['load']): Mode => ({ shape, top, load })
const NORMAL8 = mode('normal', 0xff, 'now'), NORMAL16 = mode('normal', 0xffff, 'now')
const MODES_8 = [
  NORMAL8, mode('phase', 0xff, 'top'), mode('ctc', 'ocrA', 'now'), mode('fast', 0xff, 'bottom'),
  NORMAL8, mode('phase', 'ocrA', 'top'), NORMAL8, mode('fast', 'ocrA', 'bottom'),
]
const MODES_16 = [
  NORMAL16, mode('phase', 0xff, 'top'), mode('phase', 0x1ff, 'top'), mode('phase', 0x3ff, 'top'),
  mode('ctc', 'ocrA', 'now'), mode('fast', 0xff, 'bottom'), mode('fast', 0x1ff, 'bottom'), mode('fast', 0x3ff, 'bottom'),
  mode('phase', 'icr', 'bottom'), mode('phase', 'ocrA', 'bottom'), mode('phase', 'icr', 'top'), mode('phase', 'ocrA', 'top'),
  mode('ctc', 'icr', 'now'), NORMAL16, mode('fast', 'icr', 'bottom'), mode('fast', 'ocrA', 'bottom'),
]

export type TimerConfig = typeof timer0Config
type Interrupt = Parameters<CPU['clearInterrupt']>[0]

/** One compare output: the value it compares with, and the pin it can drive */
interface Channel { value: number; next: number; action: number; interrupt: Interrupt; port: AVRIOPort; pin: number }

/** `portAt` finds a port by the address of its PORT register. A chip like the Uno's only needs ports B and D. */
export function createTimers(cpu: CPU, b: AVRIOPort, d: AVRIOPort, configs: TimerConfig[] = [timer0Config, timer1Config, timer2Config], portAt = (at: number) => at === portBConfig.PORT ? b : d): void {
  for (const config of configs) createTimer(cpu, config, portAt)
}

function createTimer(cpu: CPU, config: TimerConfig, portAt: (at: number) => AVRIOPort): void {
  const { data, writeHooks, readHooks } = cpu
  const wide = config.bits === 16
  const MAX = wide ? 0xffff : 0xff
  const modes = wide ? MODES_16 : MODES_8
  const interrupt = (address: number, flagMask: number, enableMask: number): Interrupt =>
    ({ address, flagMask, enableMask, flagRegister: config.TIFR, enableRegister: config.TIMSK })
  const channel = (address: number, flag: number, enable: number, port: number, pin: number): Channel =>
    ({ value: 0, next: 0, action: 0, interrupt: interrupt(address, flag, enable), port: portAt(port), pin })
  const A = channel(config.compAInterrupt, config.OCFA, config.OCIEA, config.compPortA, config.compPinA)
  const B = channel(config.compBInterrupt, config.OCFB, config.OCIEB, config.compPortB, config.compPinB)
  const C = config.OCRC ? channel(config.compCInterrupt, config.OCFC, config.OCIEC, config.compPortC, config.compPinC) : null
  const overflow = interrupt(config.ovfInterrupt, config.TOV, config.TOIE)

  let now: Mode = modes[0]
  let count = 0, up = true, icr = 0
  let divider = 0
  /** The cycle of the last count */
  let last = 0
  /** High byte of 16-bit registers, kept until the low byte is written */
  let high = 0
  let scheduled = false

  const top = () => (now.top === 'ocrA' ? A.value : now.top === 'icr' ? icr : now.top)
  const load = () => { A.value = A.next; B.value = B.next; if (C) C.value = C.next }
  const drive = (c: Channel, how: number) => c.port.timerOverridePin(c.pin, how)

  /** Counts until the next one where a flag, a pin or a compare value changes. 0 = never. */
  function untilNext(): number {
    const t = top()
    if (now.shape === 'phase') {
      if (t === 0) return 0
      const n = up ? Math.min(t > count ? t - count : 1, A.value > count ? A.value - count : MAX, B.value > count ? B.value - count : MAX)
        : Math.min(count > 0 ? count : 1, A.value < count ? count - A.value : MAX, B.value < count ? count - B.value : MAX)
      return !C ? n : up ? Math.min(n, C.value > count ? C.value - count : MAX) : Math.min(n, C.value < count ? count - C.value : MAX)
    }
    const wrap = (count <= t ? t : MAX) - count + 1
    const n = Math.min(wrap, untilMatch(A), untilMatch(B)); return C ? Math.min(n, untilMatch(C)) : n
  }
  function untilMatch(c: Channel): number {
    if (c.value > count) return c.value - count
    // In fast PWM the pin goes low one count after the match
    return now.shape === 'fast' && c.action >= 2 && c.value === count ? 1 : MAX + 1
  }

  function matched(c: Channel): void {
    cpu.setInterruptFlag(c.interrupt)
    if (!c.action) return
    if (now.shape === 'phase') drive(c, c.action === 1 ? TOGGLE : (c.action === 3) === up ? HIGH : LOW)
    else if (now.shape !== 'fast' || c.action === 1) act(c)
  }
  const act = (c: Channel) => drive(c, c.action === 1 ? TOGGLE : c.action === 2 ? LOW : HIGH)

  /** Moves on by `n` counts. Nothing may happen before the last of them. */
  function move(n: number): void {
    if (now.shape === 'phase') {
      const t = top()
      if (up && count >= t) up = false
      else if (!up && count === 0) up = true
      count += up ? n : -n
      if (up && count >= t) {
        up = false
        if (now.load === 'top') load()
      } else if (!up && count <= 0) {
        up = true
        cpu.setInterruptFlag(overflow)
        if (now.load === 'bottom') load()
      }
      if (count === A.value) matched(A)
      if (count === B.value) matched(B)
      if (C && count === C.value) matched(C)
      return
    }
    const t = top(), limit = count <= t ? t : MAX, before = count
    if (count + n <= limit) {
      count += n
      if (now.shape === 'fast') {
        if (A.action >= 2 && before === A.value) act(A)
        if (B.action >= 2 && before === B.value) act(B)
        if (C && C.action >= 2 && before === C.value) act(C)
      }
    } else {
      count += n - limit - 1
      if (now.load === 'bottom') load()
      if (limit === MAX || now.shape === 'fast') cpu.setInterruptFlag(overflow)
      if (now.shape === 'fast') {
        if (A.action >= 2) drive(A, A.action === 2 ? HIGH : LOW)
        if (B.action >= 2) drive(B, B.action === 2 ? HIGH : LOW)
        if (C && C.action >= 2) drive(C, C.action === 2 ? HIGH : LOW)
      }
    }
    if (count === A.value) matched(A)
    if (count === B.value) matched(B)
    if (C && count === C.value) matched(C)
  }

  /** Brings the counter up to the present. Pins change at the cycle of their count. True if the next wake-up is out of date. */
  function catchUp(): boolean {
    if (!divider) return false
    let changed = false
    const present = cpu.cycles
    let counts = Math.floor((present - last) / divider)
    while (counts > 0) {
      const wanted = untilNext()
      if (wanted === 0) { last += counts * divider; break }
      const n = Math.min(wanted, counts)
      last += n * divider
      counts -= n
      if (n === wanted) { cpu.cycles = last; move(n); changed = true } else count += now.shape === 'phase' && !up ? -n : n
    }
    cpu.cycles = present
    return changed
  }

  function wake(): void { scheduled = false; catchUp(); schedule() }
  function schedule(): void {
    if (scheduled) { cpu.clearClockEvent(wake); scheduled = false }
    const n = divider ? untilNext() : 0
    if (n) { cpu.addClockEvent(wake, last + n * divider - cpu.cycles); scheduled = true }
  }

  /** Registers may only change once the counter is up to date */
  const change = (what: (value: number, addr: number) => boolean | void) => (value: number, _old: number, addr: number) => {
    catchUp()
    const done = what(value, addr)
    schedule()
    return done
  }

  function updateMode(): void {
    const a = data[config.TCCRA], bReg = data[config.TCCRB]
    now = modes[((bReg & (wide ? 0x18 : 0x08)) >> 1) | (a & 3)]
    if (now.load === 'now') load()
    const pwm = now.shape === 'fast' || now.shape === 'phase'
    setAction(A, (a >> 6) & 3, pwm && typeof now.top === 'number')
    setAction(B, (a >> 4) & 3, pwm)
    if (C) setAction(C, (a >> 2) & 3, pwm)
  }
  function setAction(c: Channel, action: number, toggleReserved: boolean): void {
    const before = c.action
    c.action = action === 1 && toggleReserved ? 0 : action
    if (!before !== !c.action) drive(c, c.action ? FOLLOW_PORT : NONE)
  }
  function force(value: number): void {
    if (now.shape === 'fast' || now.shape === 'phase') return
    if (value & 0x80 && A.action) act(A)
    if (value & 0x40 && B.action) act(B)
    if (C && value & 0x20 && C.action) act(C)
  }

  // Counting edges of pin 4 (timer 0) or 5 (timer 1)
  const external = config.externalClockPort !== 0
  const listeners = (portAt(config.externalClockPort) as unknown as { externalClockListeners: (((level: boolean) => void) | null)[] }).externalClockListeners
  const listen = (select: number) => { listeners[config.externalClockPin] = select >= 6 ? level => { if (level === (select === 7)) step() } : null }
  function step(): void {
    const wanted = untilNext()
    if (wanted === 1) move(1)
    else if (wanted) count += now.shape === 'phase' && !up ? -1 : 1
  }

  readHooks[config.TCNT] = addr => {
    if (catchUp()) schedule()
    if (wide) data[addr + 1] = count >> 8
    return (data[addr] = count & 0xff)
  }
  const lowByte = (value: number) => (wide ? (high << 8) | value : value)
  writeHooks[config.TCNT] = change(value => {
    count = lowByte(value)
    // A write wins over a count that falls together with it
    if (divider && (cpu.cycles + 1 - last) % divider === 0) last += divider
    up = true
    if ((count === 0 && now.load === 'bottom') || (count === top() && now.load === 'top')) load()
  })
  for (const [register, c] of [[config.OCRA, A], [config.OCRB, B], ...C ? [[config.OCRC, C] as const] : []] as const) {
    writeHooks[register] = change(value => {
      c.next = lowByte(value)
      if (now.load === 'now' || (now.shape === 'phase' && top() === 0)) c.value = c.next
    })
  }
  writeHooks[config.TCCRA] = change(value => { data[config.TCCRA] = value; updateMode(); return true })
  writeHooks[config.TCCRB] = change(value => {
    data[config.TCCRB] = wide ? value : value & 0x3f
    updateMode()
    if (!wide) force(value)
    const select = value & 7
    divider = config.dividers[select as keyof TimerConfig['dividers']]
    last = cpu.cycles + 1
    if (external) listen(select)
    return true
  })
  const interrupts = [overflow, A.interrupt, B.interrupt, ...C ? [C.interrupt] : []]
  writeHooks[config.TIFR] = value => {
    for (const i of interrupts) cpu.clearInterruptByFlag(i, value)
    return true
  }
  writeHooks[config.TIMSK] = value => {
    for (const i of interrupts) cpu.updateInterruptEnable(i, value)
  }
  if (wide) {
    const keepHigh = (value: number, _old: number, addr: number) => { high = value; data[addr] = value; return true }
    for (const register of [config.TCNT, config.OCRA, config.OCRB, config.ICR, ...C ? [config.OCRC] : []]) writeHooks[register + 1] = keepHigh
    writeHooks[config.ICR] = change(value => { icr = lowByte(value) })
    writeHooks[config.TCCRC] = change(force)
  }
}
