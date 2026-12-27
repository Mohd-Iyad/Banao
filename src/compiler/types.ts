export interface CodeProblem {
  /** 1-based line in the student's code */
  line: number
  /** Plain words: "Line 10 is missing a semicolon at the end." */
  title: string
  /** Why, or what to do. "Did you mean analogWrite? Capital letters matter." */
  help: string
  /** What the compiler really said */
  raw: string
  /** Nothing is wrong with the code: the compiler itself had trouble */
  ours?: boolean
  /** The code runs, but probably does not do what was meant */
  soft?: boolean
  /** A safe one-click repair, if there is one: replace this line with this text */
  fix?: { label: string; line: number; text: string }
}
/** [first byte address, line], sorted by address. Addresses outside the student's code map to line 0. */
export type LineMap = [address: number, line: number][]
export interface Program { bytes: Uint8Array; lines: LineMap; flashUsed: number; ramUsed: number; /** Addresses: the end of the variables, and the place that says how far the rest has grown (0 if there is none) */ memory?: { end: number; heap: number }; /** For an ESP board: what goes on a real one. The simulated chip runs it. */ app?: { bytes: Uint8Array; map: ChipMap; /** `bytes` is MicroPython, and these files go beside it: libraries, and the program as main.py */ python?: { name: string; text: string }[] } }
/** Of a program on a simulated ESP board: where loop() begins, where the functions of CALLS or CALLS_8266 (elf.ts) begin, and its lines */
export interface ChipMap { loop: number; calls: number[]; lines: LineMap; /** Functions that a program calls while it waits at a serial port. ESP32 only. */ waits?: number[]; /** Where the Bluetooth of an ESP32 program is, in the order of BLE (elf.ts). Only when it has any. */ ble?: number[] }
/** What every program needs on the simulated ESP32: the chip, and what a real board has in it before the program */
export interface ChipFiles { module: WebAssembly.Module; rom: Uint8Array; boot: Uint8Array; table: Uint8Array; first: Uint8Array }
/** The same for the simulated ESP8266: the chip, and its practice Wi-Fi */
export interface Chip8266Files { chip: WebAssembly.Module; net: WebAssembly.Module }
export type AnyChip = ChipFiles | Chip8266Files
export type CompileResult = { ok: true; program: Program; /** Things worth telling although the code runs */ warnings?: CodeProblem[] } | { ok: false; problems: CodeProblem[] }
/** What the compiler is doing: looking for mistakes, building the program, joining it with the board's own code */
export type CompileStep = 'check' | 'build' | 'join'
/** 'loading' has bytes so far; 'failed' can be tried again */
export type CompilerState = { phase: 'idle' | 'ready' } | { phase: 'loading'; loaded: number; total: number } | { phase: 'failed'; why: string }
