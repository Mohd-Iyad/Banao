// The two chips of the boards that work like the Uno: where their pins, timers, serial ports and interrupts are.
// The numbers come from the datasheets of the ATmega328P and the ATmega2560.
import {
  ADCMuxInputType, ADCReference, adcConfig, eepromConfig, PCINT0, PCINT1, PCINT2, portAConfig, portBConfig, portCConfig, portDConfig, portEConfig, portFConfig,
  portGConfig, portHConfig, portJConfig, portKConfig, portLConfig, spiConfig, timer0Config, timer1Config, timer2Config, twiConfig, usart0Config, watchdogConfig, type ADCMuxInput,
} from 'avr8js'
import type { AvrBoard } from '../../compiler/boards'
import type { TimerConfig } from './timer'

type PortConfig = typeof portBConfig
export interface Chip {
  flashBytes: number; ramEnd: number; eepromBytes: number
  /** Where the registers end and the memory begins */
  firstRam: number
  /** For each port, the pin of the board on each of its 8 bits */
  ports: { config: PortConfig; pins: (string | null)[] }[]
  timers: TimerConfig[]
  /** The first serial port goes to the computer. The others only go to their pins. */
  usarts: { config: typeof usart0Config; rx: string; tx: string }[]
  adc: typeof adcConfig
  eeprom: typeof eepromConfig; twi: typeof twiConfig; spi: typeof spiConfig; watchdog: typeof watchdogConfig
}
const row = (from: number, to: number, pre = '') => Array.from({ length: to - from + 1 }, (_, i) => pre + (from + i))

const ATMEGA328P: Chip = {
  flashBytes: 0x8000, ramEnd: 0x8ff, eepromBytes: 1024, firstRam: 0x100,
  ports: [{ config: portBConfig, pins: row(8, 13) }, { config: portCConfig, pins: row(0, 5, 'A') }, { config: portDConfig, pins: row(0, 7) }],
  timers: [timer0Config, timer1Config, timer2Config], usarts: [{ config: usart0Config, rx: '0', tx: '1' }],
  adc: adcConfig, eeprom: eepromConfig, twi: twiConfig, spi: spiConfig, watchdog: watchdogConfig,
}

/** Interrupts have a number in the datasheet. Each takes two words at the start of the program. */
const at = (n: number) => n * 2
/** Interrupt pins INT0 to INT7 */
const edge = (index: number) => ({ EICR: index < 4 ? 0x69 : 0x6a, EIMSK: 0x3d, EIFR: 0x3c, index, iscOffset: (index & 3) * 2, interrupt: at(1 + index) })
const wide = (base: number, flag: number, first: number, port: number, pins: [number, number, number], clock: [port: number, pin: number]): TimerConfig => ({
  ...timer1Config, TCCRA: base, TCCRB: base + 1, TCCRC: base + 2, TCNT: base + 4, ICR: base + 6, OCRA: base + 8, OCRB: base + 10, OCRC: base + 12, TIFR: 0x35 + flag, TIMSK: 0x6e + flag, OCFC: 8, OCIEC: 8,
  captureInterrupt: at(first), compAInterrupt: at(first + 1), compBInterrupt: at(first + 2), compCInterrupt: at(first + 3), ovfInterrupt: at(first + 4),
  compPortA: port, compPortB: port, compPortC: port, compPinA: pins[0], compPinB: pins[1], compPinC: pins[2], externalClockPort: clock[0], externalClockPin: clock[1],
})
const serial = (base: number, first: number): typeof usart0Config => ({
  rxCompleteInterrupt: at(first), dataRegisterEmptyInterrupt: at(first + 1), txCompleteInterrupt: at(first + 2),
  UCSRA: base, UCSRB: base + 1, UCSRC: base + 2, UBRRL: base + 4, UBRRH: base + 5, UDR: base + 6,
})
const channel = (n: number): ADCMuxInput => ({ type: ADCMuxInputType.SingleEnded, channel: n })

const ATMEGA2560: Chip = {
  flashBytes: 0x40000, ramEnd: 0x21ff, eepromBytes: 4096, firstRam: 0x200,
  ports: [
    { config: portAConfig, pins: row(22, 29) },
    { config: { ...portBConfig, pinChange: { ...PCINT0, pinChangeInterrupt: at(9) } }, pins: ['53', '52', '51', '50', '10', '11', '12', '13'] },
    { config: { ...portCConfig, pinChange: undefined }, pins: row(30, 37).reverse() },
    { config: { ...portDConfig, pinChange: undefined, externalInterrupts: [0, 1, 2, 3].map(edge) }, pins: ['21', '20', '19', '18', null, null, null, '38'] },
    { config: { ...portEConfig, externalInterrupts: [null, null, null, null, ...[4, 5, 6, 7].map(edge)] }, pins: ['0', '1', null, '5', '2', '3', null, null] },
    { config: portFConfig, pins: row(0, 7, 'A') },
    { config: portGConfig, pins: ['41', '40', '39', null, null, '4', null, null] },
    { config: portHConfig, pins: ['17', '16', null, '6', '7', '8', '9', null] },
    { config: { ...portJConfig, pinChange: { ...PCINT1, pinChangeInterrupt: at(10), mask: 3, offset: 1 } }, pins: ['15', '14'] },
    { config: { ...portKConfig, pinChange: { ...PCINT2, pinChangeInterrupt: at(11) } }, pins: row(8, 15, 'A') },
    { config: portLConfig, pins: row(42, 49).reverse() },
  ],
  timers: [
    { ...timer0Config, compAInterrupt: at(21), compBInterrupt: at(22), ovfInterrupt: at(23), compPortA: portBConfig.PORT, compPinA: 7, compPortB: portGConfig.PORT, compPinB: 5, externalClockPort: portDConfig.PORT, externalClockPin: 7 },
    wide(0x80, 1, 16, portBConfig.PORT, [5, 6, 7], [portDConfig.PORT, 6]),
    { ...timer2Config, compAInterrupt: at(13), compBInterrupt: at(14), ovfInterrupt: at(15), compPortA: portBConfig.PORT, compPinA: 4, compPortB: portHConfig.PORT, compPinB: 6 },
    wide(0x90, 3, 31, portEConfig.PORT, [3, 4, 5], [portEConfig.PORT, 6]),
    wide(0xa0, 4, 41, portHConfig.PORT, [3, 4, 5], [portHConfig.PORT, 7]),
    wide(0x120, 5, 46, portLConfig.PORT, [3, 4, 5], [portLConfig.PORT, 2]),
  ],
  usarts: [
    { config: serial(0xc0, 25), rx: '0', tx: '1' }, { config: serial(0xc8, 36), rx: '19', tx: '18' }, { config: serial(0xd0, 51), rx: '17', tx: '16' }, { config: serial(0x130, 54), rx: '15', tx: '14' },
  ],
  adc: {
    ...adcConfig, adcInterrupt: at(29), numChannels: 16, muxInputMask: 0x3f, adcReferences: [ADCReference.AREF, ADCReference.AVCC, ADCReference.Internal1V1, ADCReference.Internal2V56],
    muxChannels: {
      ...Object.fromEntries(Array.from({ length: 16 }, (_, n) => [n < 8 ? n : 0x18 + n, channel(n)])),
      0x1e: { type: ADCMuxInputType.Constant, voltage: 1.1 }, 0x1f: { type: ADCMuxInputType.Constant, voltage: 0 },
    },
  },
  eeprom: { ...eepromConfig, eepromReadyInterrupt: at(30) }, twi: { ...twiConfig, twiInterrupt: at(39) }, spi: { ...spiConfig, spiInterrupt: at(24) }, watchdog: { ...watchdogConfig, watchdogInterrupt: at(12) },
}

export const CHIPS: Record<AvrBoard, Chip> = { uno: ATMEGA328P, nano: ATMEGA328P, mega: ATMEGA2560 }
