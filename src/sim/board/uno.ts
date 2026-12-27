// The boards that work like the Uno: an ATmega328P (Uno, Nano) or an ATmega2560 (Mega) built from avr8js parts, with our own instruction loop,
// timers and serial ports. What differs between the chips is in chips.ts.
import { callerLine } from './caller'
import {
  ADCMuxInputType, ADCReference, AVRADC, AVREEPROM, AVRIOPort, AVRTWI, AVRWatchdog, CPU, EEPROMMemoryBackend,
  type ADCMuxInput, type AVRClock,
} from 'avr8js'
import type { AvrBoard } from '../../compiler/boards'
import type { Answerer } from './answer'
import { createSpi, type Spi, type SpiPins } from './spi'
import { joinBus } from './bus'
import { CHIPS } from './chips'
import { createCore, type Core, roomOf } from './core'
import { SPECS } from './specs'
import { createTimers } from './timer'
import type { Board, BoardHost, PinDrive } from './types'
import { createUsart, type Usart } from './usart'

export interface Uno extends Board {
  /** Make a running runUntil() return after the current instruction. For use inside a BoardHost call. */
  stop(): void
}

const HZ = 16_000_000
const MCUSR = 0x54, PCICR = 0x68
const POWER_ON = 1, RESET_BUTTON = 2, WATCHDOG = 8
const ADSC = 0x40, ADEN_ADATE = 0xa0

const INPUT: PinDrive = Object.freeze({ mode: 'input', high: false })
const PULLUP: PinDrive = Object.freeze({ mode: 'pullup', high: true })
const OUTPUT_LOW: PinDrive = Object.freeze({ mode: 'output', high: false })
const OUTPUT_HIGH: PinDrive = Object.freeze({ mode: 'output', high: true })

interface Built { cpu: CPU; spi: Spi; core: Core; usarts: Usart[]; ports: AVRIOPort[]; report(): void; /** Other pins are looked at */ look(): void }

export function createUno(host: BoardHost, type: AvrBoard = 'uno'): Uno {
  const { flashBytes: FLASH_BYTES, eepromBytes: EEPROM_BYTES, ports: PORTS, ...plan } = CHIPS[type], PINS = SPECS[type].pins
  const PLACES = new Map(PORTS.flatMap(({ pins }, port) => pins.flatMap((pin, bit) => pin ? [[pin, { port, bit }] as const] : [])))
  const flash = new Uint16Array(FLASH_BYTES / 2).fill(0xffff)
  let eeprom = new EEPROMMemoryBackend(EEPROM_BYTES)
  /** What the host was last told about each port: which pins drive, and which are high or pulled up */
  const told = PORTS.map(() => ({ output: 0, high: 0 }))
  const levels = new Map<string, boolean>()
  const SENDER = plan.usarts[0].tx, WIRE = SPECS[type].wire ?? ['A4', 'A5']
  let bits = false, twoWire = false
  let running = false
  let resetCause = 0
  let dataEnd = 0, stopped = false
  const SPI_PINS = type === 'mega' ? { ss: '53', mosi: '51', miso: '50', sck: '52' } : { ss: '10', mosi: '11', miso: '12', sck: '13' }
  const spiAt = (Object.keys(SPI_PINS) as (keyof SpiPins)[]).map(id => { const { port, bit } = PLACES.get(SPI_PINS[id])!; return { name: [port, id] as const, mask: 1 << bit } }), spiPorts = [...new Set(spiAt.map(x => x.name[0]))]
  let answers: Answerer | null = null
  let chip = build(POWER_ON, 0)

  /** A reset builds the chip again, so no register or half-finished job can survive it */
  function build(cause: number, cycle: number): Built {
    const cpu = new CPU(flash, 0x10000 - 0x100)
    cpu.SP = plan.ramEnd
    cpu.cycles = cycle
    cpu.data[MCUSR] = cause
    // avr8js's watchdog calls this from inside a clock event: finish that first, then reset
    cpu.reset = () => requestReset(WATCHDOG)

    const ports = PORTS.map(({ config }) => new AVRIOPort(cpu, config))
    fixPinChange(cpu, ports)
    const portAt = (at: number) => ports[Math.max(0, PORTS.findIndex(p => p.config.PORT === at))]
    createTimers(cpu, ports[0], ports[2], plan.timers, portAt)
    /** What a serial port that is wired to parts puts on its pin now */
    const sends = plan.usarts.map(() => true)
    const usarts = plan.usarts.map(({ config, rx, tx }, n) => {
      const mine = [...new Set([PLACES.get(rx)!.port, PLACES.get(tx)!.port])], tell = () => mine.forEach(i => reports[i]())
      return createUsart(cpu, n ? () => {} : byte => host.onSerial(byte, cpu.cycles), tell, config, high => { if (n || bits) sends[n] = high; tell() }, n ? undefined : () => !bits)
    })
    attachAdc(cpu)
    new AVREEPROM(cpu, eeprom, plan.eeprom)
    /** The levels of the two-wire bus while it is talking, or null */
    let lines: boolean[] | null = null
    const wires = WIRE.map(id => PLACES.get(id)!), moved = () => new Set(wires.map(w => w.port)).forEach(i => reports[i]())
    answers?.drop()
    answers = joinBus(cpu, new AVRTWI(cpu, plan.twi, HZ), host, { get on() { return twoWire }, set(sda, scl) { lines = twoWire && !(sda && scl) ? [sda, scl] : null; moved() } })
    const spi = createSpi(cpu, plan.spi, HZ, SPI_PINS, pin => levels.get(pin) ?? false, () => spiPorts.forEach(i => reports[i]()))
    new AVRWatchdog(cpu, plan.watchdog, { frequency: HZ } as AVRClock)

    const reports = ports.map((port, i) => {
      const { config, pins } = PORTS[i]
      const driven = port as unknown as { lastValue: number }
      const talks = plan.usarts.flatMap(({ rx, tx }, n) => [{ n, at: PLACES.get(rx)!, listens: true }, { n, at: PLACES.get(tx)!, listens: false }]).filter(x => x.at.port === i).map(x => ({ ...x, mask: 1 << x.at.bit }))
      return () => {
        let output = cpu.data[config.DDR], high = driven.lastValue & output | cpu.data[config.PORT] & ~output
        // A serial port takes over one pin as an input and another as an output that rests high.
        // The listening pin of ports 1 to 3 is held high very weakly, so that a pin with no wire does not fill the port with noise.
        for (const { n, mask, listens } of talks) {
          if (listens) { if (usarts[n].receiving) { output &= ~mask; high = high & ~mask | (n ? mask : cpu.data[config.PORT] & mask) } }
          else if (usarts[n].sending) { output |= mask; high = sends[n] ? high | mask : high & ~mask }
        }
        // A wire of the bus is pulled down, or let go so that a resistor pulls it up
        if (lines) wires.forEach(({ port, bit }, k) => { if (port !== i) return; const mask = 1 << bit; if (lines![k]) { output &= ~mask; high |= mask } else { output |= mask; high &= ~mask } })
        if (spi.role) for (const { name, mask } of spiAt) if (name[0] === i) {
          const send = spi.role === 'sends', id = name[1]
          // The hardware makes its inputs listen. What it sends only comes out of pins that the program made outputs.
          if (send ? id === 'miso' : id !== 'miso' || !spi.chosen) { if (!send || id !== 'ss') output &= ~mask }
          else if (id !== 'ss') { const up = id === 'sck' ? spi.clock : id === 'mosi' ? spi.sent : spi.answer; if (output & mask) high = up ? high | mask : high & ~mask }
        }
        const before = told[i], changed = (output ^ before.output) | (high ^ before.high)
        before.output = output
        before.high = high
        for (let bit = 0; bit < pins.length; bit++) {
          const mask = 1 << bit
          const pin = pins[bit]
          if (changed & mask && pin) host.onPin(pin, output & mask ? (high & mask ? OUTPUT_HIGH : OUTPUT_LOW) : high & mask ? PULLUP : INPUT, cpu.cycles)
        }
      }
    })
    ports.forEach((port, i) => {
      port.addListener(reports[i])
      PORTS[i].pins.forEach((pin, bit) => { if (pin && levels.get(pin)) port.setPin(bit, true) })
    })
    plan.usarts.forEach(({ rx }, n) => { if (n) usarts[n].hear(levels.get(rx) ?? true) })
    return { cpu, spi, core: createCore(cpu, plan.firstRam, { end: dataEnd, full: () => host.onFull?.() }), usarts, ports, report: () => reports.forEach(r => r()), look() { if (!bits) sends[0] = true; if (!twoWire) lines = null; reports.forEach(r => r()) } }
  }

  function attachAdc(cpu: CPU): void {
    const adcConfig = plan.adc, adc = new AVRADC(cpu, adcConfig)
    const { data } = cpu
    let input: ADCMuxInput
    let volts = 0
    const sample = () => {
      if (input.type === ADCMuxInputType.SingleEnded) volts = PINS.includes('A' + input.channel) ? host.readVolts('A' + input.channel, cpu.cycles) : 0
      else if (input.type === ADCMuxInputType.Constant) volts = input.voltage
      else volts = 0.378125 // the chip's own temperature sensor at 25 C
    }
    const finish = () => {
      // AREF is not connected to anything, so it sits at the 5 V supply like AVcc
      const reference = adc.referenceVoltageType === ADCReference.Internal1V1 ? 1.1 : adc.referenceVoltageType === ADCReference.Internal2V56 ? 2.56 : 5
      // The tiny extra keeps solver rounding (2.4999999 V) from costing one step
      adc.completeADCRead(Math.max(0, Math.min(1023, Math.floor((volts / reference) * 1024 + 1e-4))))
      const status = data[adcConfig.ADCSRA]
      const freeRunning = (status & ADEN_ADATE) === ADEN_ADATE && !(data[adcConfig.ADCSRB] & 7)
      if (freeRunning) cpu.writeData(adcConfig.ADCSRA, status | ADSC)
    }
    adc.onADCRead = next => {
      input = next
      // The first conversion after switching on takes 25 ADC clocks and samples late in it
      const clock = adc.prescaler, first = adc.sampleCycles > 13 * clock
      cpu.addClockEvent(sample, (first ? 13.5 : 1.5) * clock)
      cpu.addClockEvent(finish, adc.sampleCycles)
    }
  }

  function requestReset(cause: number): void {
    resetCause = cause
    if (running) chip.core.stop()
    else applyReset()
  }
  function applyReset(): void {
    const cause = resetCause
    resetCause = 0
    chip = build(cause, chip.cpu.cycles)
    chip.report()
  }

  return {
    hz: HZ,
    get cycle() { return chip.cpu.cycles },
    pins: PINS,
    caller: lineAt => callerLine(chip.cpu, chip.cpu.data.length - 1, lineAt),
    get pc() { return (chip.cpu.pc * 2) % FLASH_BYTES },
    room: heap => roomOf(chip.cpu, heap),
    load(program, end = 0) {
      dataEnd = end
      chip.core.stop()
      const bytes = new Uint8Array(flash.buffer)
      bytes.fill(0xff)
      bytes.set(program.subarray(0, FLASH_BYTES))
      eeprom = new EEPROMMemoryBackend(EEPROM_BYTES)
      chip = build(POWER_ON, 0)
      chip.report()
    },
    reset() { requestReset(RESET_BUTTON) },
    runUntil(cycle) {
      stopped = false
      running = true
      try {
        while (!stopped && chip.cpu.cycles < cycle) {
          chip.core.run(cycle)
          if (resetCause) applyReset()
        }
      } finally { running = false }
    },
    stop() { stopped = true; chip.core.stop() },
    setLevel(pin, high) {
      if (levels.get(pin) === high) return
      levels.set(pin, high)
      const at = PLACES.get(pin)
      if (at) chip.ports[at.port].setPin(at.bit, high)
      plan.usarts.forEach(({ rx }, n) => { if (n && rx === pin) chip.usarts[n].hear(high) })
    },
    get answers() { return answers! },
    shift: (pin, high) => chip.spi.shift(pin, high),
    get chosen() { return chip.spi.chosen },
    get gives() { const { port, bit } = PLACES.get(SPI_PINS.miso)!; return chip.spi.role === 'answers' && chip.cpu.data[PORTS[port].config.DDR] >> bit & 1 ? SPI_PINS.miso : null },
    serialIn(bytes) { chip.usarts[0].receive(bytes) },
    show(looked, wired) { const b = looked.has(SENDER) || wired.has(SENDER), t = WIRE.some(id => looked.has(id)); if (b === bits && t === twoWire) return; bits = b; twoWire = t; chip.look() },
  }
}

/** avr8js forgets a waiting pin change when any PCMSK register is written, and never looks at PCICR */
function fixPinChange(cpu: CPU, ports: AVRIOPort[]): void {
  for (const PCMSK of [0x6b, 0x6c, 0x6d]) delete cpu.writeHooks[PCMSK]
  cpu.writeHooks[PCICR] = value => {
    for (const port of ports) {
      const { PCINT } = port as unknown as { PCINT: Parameters<CPU['updateInterruptEnable']>[0] | null }
      if (PCINT) cpu.updateInterruptEnable(PCINT, value)
    }
  }
}
