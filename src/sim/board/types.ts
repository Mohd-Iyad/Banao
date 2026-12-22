// One interface for every board. The simulator never needs to know which board it has.

export interface PinDrive { mode: 'input' | 'pullup' | 'output'; high: boolean }
export interface BoardHost {
  /** The board changed how it drives a pin. Called at the exact cycle, before the program goes on. */
  onPin(pin: string, drive: PinDrive, cycle: number): void
  /** The program is measuring an analog pin at this cycle: move the circuit to that moment and answer in volts. */
  readVolts(pin: string, cycle: number): number
  onSerial(byte: number, cycle: number): void
}
export interface Board {
  readonly hz: number
  readonly cycle: number
  /** Pins this board has, by the ids used in its PartDef ("0".."13", "A0".."A5") */
  readonly pins: readonly string[]
  /** Program as raw flash bytes from address 0. Also resets. */
  load(program: Uint8Array): void
  reset(): void
  /** Run until this cycle (it may pass it by one instruction) */
  runUntil(cycle: number): void
  /** End the current runUntil early. Can be called from inside a BoardHost callback, for example to time an echo exactly. */
  stop(): void
  /** The circuit tells the board what level an input pin sees now */
  setLevel(pin: string, high: boolean): void
  serialIn(bytes: Uint8Array): void
  /** Current program address in bytes, for finding the code line */
  readonly pc: number
}
