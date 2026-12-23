// The Uno-compatible board: an ATmega328P built from avr8js parts, with our own instruction loop, timers and serial port.
import {
  ADCMuxInputType, ADCReference, AVRADC, AVREEPROM, AVRIOPort, AVRSPI, AVRTWI, AVRWatchdog, CPU, EEPROMMemoryBackend, PCINT0, PCINT1, PCINT2,
  adcConfig, portBConfig, portCConfig, portDConfig, spiConfig, twiConfig, watchdogConfig, type ADCMuxInput, type AVRClock,
} from 'avr8js'
import { joinBus } from './bus'
import { createCore, type Core } from './core'
import { createTimers } from './timer'
import type { Board, BoardHost, PinDrive } from './types'
import { createUsart, type Usart } from './usart'

export interface Uno extends Board {
  /** Make a running runUntil() return after the current instruction. For use inside a BoardHost call. */
  stop(): void
}

const HZ = 16_000_000
const FLASH_BYTES = 0x8000
const RAM_END = 0x8ff
const EEPROM_BYTES = 1024
const MCUSR = 0x54, PCICR = 0x68
const POWER_ON = 1, RESET_BUTTON = 2, WATCHDOG = 8
const ADSC = 0x40, ADEN_ADATE = 0xa0

const PORTS = [
  { config: portBConfig, pins: ['8', '9', '10', '11', '12', '13'] },
  { config: portCConfig, pins: ['A0', 'A1', 'A2', 'A3', 'A4', 'A5'] },
  { config: portDConfig, pins: ['0', '1', '2', '3', '4', '5', '6', '7'] },
]
const PINS = [...Array.from({ length: 14 }, (_, i) => String(i)), 'A0', 'A1', 'A2', 'A3', 'A4', 'A5']
const PLACES = new Map(PORTS.flatMap(({ pins }, port) => pins.map((pin, bit) => [pin, { port, bit }] as const)))

const INPUT: PinDrive = Object.freeze({ mode: 'input', high: false })
const PULLUP: PinDrive = Object.freeze({ mode: 'pullup', high: true })
const OUTPUT_LOW: PinDrive = Object.freeze({ mode: 'output', high: false })
const OUTPUT_HIGH: PinDrive = Object.freeze({ mode: 'output', high: true })

interface Chip { cpu: CPU; core: Core; usart: Usart; ports: AVRIOPort[]; report(): void }

export function createUno(host: BoardHost): Uno {
  const flash = new Uint16Array(FLASH_BYTES / 2).fill(0xffff)
  let eeprom = new EEPROMMemoryBackend(EEPROM_BYTES)
  /** What the host was last told about each port: which pins drive, and which are high or pulled up */
  const told = PORTS.map(() => ({ output: 0, high: 0 }))
  const levels = new Map<string, boolean>()
  let running = false
  let resetCause = 0
  let stopped = false
  let chip = build(POWER_ON, 0)

  /** A reset builds the chip again, so no register or half-finished job can survive it */
  function build(cause: number, cycle: number): Chip {
    const cpu = new CPU(flash, 0x10000 - 0x100)
    cpu.SP = RAM_END
    cpu.cycles = cycle
    cpu.data[MCUSR] = cause
    // avr8js's watchdog calls this from inside a clock event: finish that first, then reset
    cpu.reset = () => requestReset(WATCHDOG)

    const ports = PORTS.map(({ config }) => new AVRIOPort(cpu, config))
    fixPinChange(cpu, ports)
    createTimers(cpu, ports[0], ports[2])
    const usart = createUsart(cpu, byte => host.onSerial(byte, cpu.cycles), () => reports[2]())
    attachAdc(cpu)
    new AVREEPROM(cpu, eeprom)
    joinBus(cpu, new AVRTWI(cpu, twiConfig, HZ), host)
    new AVRSPI(cpu, spiConfig, HZ)
    new AVRWatchdog(cpu, watchdogConfig, { frequency: HZ } as AVRClock)

    const reports = ports.map((port, i) => {
      const { config, pins } = PORTS[i]
      const driven = port as unknown as { lastValue: number }
      return () => {
        let output = cpu.data[config.DDR], high = driven.lastValue & output | cpu.data[config.PORT] & ~output
        // The serial port takes over pin 0 as an input and pin 1 as an output that rests high
        if (i === 2 && usart.receiving) { output &= ~1; high = high & ~1 | cpu.data[config.PORT] & 1 }
        if (i === 2 && usart.sending) { output |= 2; high |= 2 }
        const before = told[i], changed = (output ^ before.output) | (high ^ before.high)
        before.output = output
        before.high = high
        for (let bit = 0; bit < pins.length; bit++) {
          const mask = 1 << bit
          if (changed & mask) host.onPin(pins[bit], output & mask ? (high & mask ? OUTPUT_HIGH : OUTPUT_LOW) : high & mask ? PULLUP : INPUT, cpu.cycles)
        }
      }
    })
    ports.forEach((port, i) => {
      port.addListener(reports[i])
      PORTS[i].pins.forEach((pin, bit) => { if (levels.get(pin)) port.setPin(bit, true) })
    })
    return { cpu, core: createCore(cpu), usart, ports, report: () => reports.forEach(r => r()) }
  }

  function attachAdc(cpu: CPU): void {
    const adc = new AVRADC(cpu, adcConfig)
    const { data } = cpu
    let input: ADCMuxInput
    let volts = 0
    const sample = () => {
      if (input.type === ADCMuxInputType.SingleEnded) volts = input.channel < 6 ? host.readVolts('A' + input.channel, cpu.cycles) : 0
      else if (input.type === ADCMuxInputType.Constant) volts = input.voltage
      else volts = 0.378125 // the chip's own temperature sensor at 25 C
    }
    const finish = () => {
      // AREF is not connected to anything, so it sits at the 5 V supply like AVcc
      const reference = adc.referenceVoltageType === ADCReference.Internal1V1 ? 1.1 : 5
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
    get pc() { return (chip.cpu.pc * 2) % FLASH_BYTES },
    load(program) {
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
    },
    serialIn(bytes) { chip.usart.receive(bytes) },
  }
}

/** avr8js forgets a waiting pin change when any PCMSK register is written, and never looks at PCICR */
function fixPinChange(cpu: CPU, ports: AVRIOPort[]): void {
  for (const { PCMSK } of [PCINT0, PCINT1, PCINT2]) delete cpu.writeHooks[PCMSK]
  cpu.writeHooks[PCICR] = value => {
    for (const port of ports) {
      const { PCINT } = port as unknown as { PCINT: Parameters<CPU['updateInterruptEnable']>[0] }
      cpu.updateInterruptEnable(PCINT, value)
    }
  }
}
