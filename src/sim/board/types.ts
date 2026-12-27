// One interface for every board. The simulator never needs to know which board it has.

import type { Answerer } from './answer'
import type { PhoneDo, PhoneView } from '../phone'
import type { SocketDo, SocketSays } from '../socket'
/** `volts`: a pin that gives any voltage (the ESP32's two DAC pins) */
export interface PinDrive { mode: 'input' | 'pullup' | 'pulldown' | 'output'; high: boolean; volts?: number }
/** output: the pin can only listen. analog: it cannot measure. radio: it cannot measure while Wi-Fi is on. */
export type Cannot = 'output' | 'analog' | 'radio'
/** Parts on the two-wire bus (I2C) */
export interface Bus {
  /** The board calls a part by its address. False if nobody answers. */
  open(address: number, write: boolean): boolean
  write(byte: number): void
  read(): number
  /** The bus is let go, or begins anew */
  end?(): void
  /** Another board with this address that listens on the same two wires. Its answers come later. */
  other?(address: number): Talk | null
}
/** A talk with another board. `at`: cycles from now until the bits of this step are through. */
export interface Talk {
  call(address: number, write: boolean, at: number, reply: (yes: boolean) => void): void
  write(byte: number, at: number, reply: (yes: boolean) => void): void
  read(more: boolean, bit: number, reply: (byte: number) => void): void
  end(again?: boolean): void
}
/** One end of a connection between two boards */
export interface Pipe { /** The other board took it */ open(): void; hear(b: Uint8Array): void; /** The other board has said everything, or said no */ end(): void }
export interface BoardHost {
  /** The board changed how it drives a pin. Called at the exact cycle, before the program goes on. */
  onPin(pin: string, drive: PinDrive, cycle: number): void
  /** The program is measuring an analog pin at this cycle: move the circuit to that moment and answer in volts. */
  readVolts(pin: string, cycle: number): number
  onSerial(byte: number, cycle: number): void
  bus?: Bus
  /** An ESP board asks for a page of the internet (1), or answers somebody who opened its own page (2) */
  onNet?(what: 1 | 2, bytes: Uint8Array): void
  /** Which of the ESP boards in the circuit this is: 0, 1. Its radio address and its place on the Wi-Fi follow from that. */
  nth?: number
  /** ESP boards: a radio frame for another board (ESP-NOW). True: a board with that address heard it. */
  onAir?(frame: Uint8Array, cycle: number): boolean
  /** ESP boards: a connection to another board at this address of the practice Wi-Fi. Null: there is no such board. */
  onReach?(to: string, port: number, me: Pipe): Pipe | null
  /** ESP boards: what the board says to a page that keeps a line open */
  onSocket?(says: SocketSays): void
  /** ESP boards: something for the message server */
  onMessage?(bytes: Uint8Array): void
  /** ESP32: sound that went out over I2S. The pins of the data, the bit clock and the word clock, '' for none. */
  onSound?(pins: string[], rate: number, samples: Int16Array): void
  /** What the phone beside the board shows now */
  onPhone?(view: PhoneView): void
  /** The program ran over its own memory */
  onFull?(): void
  /** The program asks something of a pin that it cannot do */
  onCannot?(pin: string, why: Cannot): void
}
export interface Board {
  readonly hz: number
  readonly cycle: number
  /** Pins this board has, by the ids used in its PartDef ("0".."13", "A0".."A5") */
  readonly pins: readonly string[]
  /** Program as raw flash bytes from address 0. Also resets. */
  load(program: Uint8Array, dataEnd?: number): void
  /** Bytes left between what the program keeps (its last address is at `heap`) and what it is busy with. Null while it keeps nothing. */
  room(heap: number): number | null
  reset(): void
  /** Run until this cycle (it may pass it by one instruction) */
  runUntil(cycle: number): void
  /** End the current runUntil early. Can be called from inside a BoardHost callback, for example to time an echo exactly. */
  stop(): void
  /** The circuit tells the board what level an input pin sees now */
  setLevel(pin: string, high: boolean): void
  serialIn(bytes: Uint8Array): void
  /** SPI from another board: a pin changes at this very moment. After the last bit of a byte: what the chip has to do about it, a moment later. */
  shift?(pin: string, high: boolean): (() => void) | null
  /** Another board has chosen this one with its SS pin */
  readonly chosen?: boolean
  /** The pin that gives answers on SPI, once the program made it an output. It is loose while nobody asks, and that is no mistake. */
  readonly gives?: string | null
  /** The side of the two-wire bus that answers other boards */
  readonly answers?: Answerer
  /** ESP boards: the page that was asked for (1), a visitor for the board's own page (2), or a message (4) */
  netIn?(what: 1 | 2 | 4, bytes: Uint8Array): void
  /** The real ESP boards: a visitor who sends something else than a form, such as JSON */
  visitWith?(text: string, type: string): void
  /** The real ESP boards: a page of the board keeps a line open */
  socket?(what: SocketDo, id: number, text?: string | Uint8Array, port?: number): void
  /** The real ESP boards: another board sent this radio frame */
  air?(frame: Uint8Array): void
  /** The real ESP boards: the board at this address makes a connection to this one. Null: it has too many. */
  called?(port: number, from: Pipe, who: string): Pipe | null
  /** Is this its radio address, with the radio on? */
  hears?(address: Uint8Array): boolean
  /** ESP32: a finger on a touch pin */
  touch?(pin: number, on: boolean): void
  /** ESP32: something that a person does on the phone */
  phone?(what: PhoneDo): void
  /**
   * The pins that an instrument looks at, and the pins with a wire. The serial port and the two-wire bus work with whole bytes;
   * the bits on their pins are only made when they matter: for the serial port with either, for the bus while somebody looks.
   */
  show(looked: ReadonlySet<string>, wired: ReadonlySet<string>): void
  /** Current program address in bytes, for finding the code line */
  readonly pc: number
  /** The student's line that led to the library code the chip is in now, or 0 */
  caller(lineAt: (address: number) => number): number
}
