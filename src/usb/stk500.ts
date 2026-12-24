// Talks to the small starter program (the bootloader) that every Uno and Nano has on its chip. It takes a new program over the USB cable.
// The language is STK500 version 1, as in the source of Optiboot, the starter program of the Uno.

/** Why it did not work. 'lost': it answered at first, then stopped. 'chip': it answers, but it is no Uno or Nano. */
export type Why = 'busy' | 'gone' | 'silent' | 'lost' | 'chip' | 'big' | 'differs' | 'stopped'
export class UsbError extends Error {
  why: Why
  constructor(why: Why) { super(why); this.why = why }
}

/** A cable to the board. `take` waits for exactly this many bytes, and throws 'silent' after `ms`. */
export interface Cable {
  open(baud: number): Promise<void>
  /** Presses the reset button of the board, through the cable */
  reset(): Promise<void>
  send(bytes: Uint8Array): Promise<void>
  take(count: number, ms: number): Promise<Uint8Array>
  /** Forget everything that has arrived */
  clear(): void
  close(): Promise<void>
}
export type Told = { phase: 'wake' } | { phase: 'write' | 'check'; part: number }

export const pause = (ms: number) => new Promise<void>(r => setTimeout(r, ms))
const PAGE = 128, FLASH = 0x46, END = 0x20, IN_SYNC = 0x14, OK = 0x10, SIGNATURE = [0x1e, 0x95, 0x0f]
const HELLO = 0x30, START = 0x50, LEAVE = 0x51, ADDRESS = 0x55, WRITE = 0x64, READ = 0x74, WHO = 0x75
/** Speed, and room for the program. The older starter program, on many Nanos, is slower and four times as big. */
const KINDS = [{ baud: 115200, room: 32256 }, { baud: 57600, room: 30720 }]

async function ask(cable: Cable, command: ArrayLike<number>, answer = 0): Promise<Uint8Array> {
  const all = new Uint8Array(command.length + 1); all.set(command); all[command.length] = END
  await cable.send(all)
  const got = await cable.take(answer + 2, 1000)
  if (got[0] !== IN_SYNC || got[answer + 1] !== OK) throw new UsbError('silent')
  return got.subarray(1, answer + 1)
}

/** Did the starter program answer? The old sketch may still be talking, so the answer is looked for between other bytes. */
async function greet(cable: Cable): Promise<boolean> {
  try {
    for (let i = 0; i < 2; i++) {
      await cable.send(Uint8Array.of(HELLO, END))
      for (let last = 0, end = performance.now() + 500, left = 500; left > 0; left = end - performance.now()) {
        let b: number; try { b = (await cable.take(1, left))[0] } catch (e) { if (e instanceof UsbError && e.why === 'silent') break; throw e }
        if (last === IN_SYNC && b === OK) { await pause(60); cable.clear(); await ask(cable, [HELLO]); return true }
        last = b
      }
    }
  } catch (e) { if (!(e instanceof UsbError) || e.why !== 'silent') throw e }
  return false
}

async function wake(cable: Cable, check: () => void) {
  for (let round = 0; round < 3; round++) for (const kind of KINDS) {
    check(); await cable.open(kind.baud); await cable.reset(); cable.clear()
    if (await greet(cable)) return kind
    await cable.close()
  }
  throw new UsbError('silent')
}

/** Puts a program on the board, reads it back, and starts it. `touched`: the old program is no longer whole. Always closes the cable. */
export async function flash(cable: Cable, program: Uint8Array, tell: (t: Told) => void, stop: AbortSignal, touched: () => void) {
  const check = () => { if (stop.aborted) throw new UsbError('stopped') }
  let awake = false
  try {
    tell({ phase: 'wake' })
    const { room } = await wake(cable, check); awake = true
    if ((await ask(cable, [WHO], 3)).some((b, i) => b !== SIGNATURE[i])) throw new UsbError('chip')
    if (program.length > room) throw new UsbError('big')
    await ask(cable, [START])
    const pages = Math.ceil(program.length / PAGE), whole = new Uint8Array(pages * PAGE).fill(0xff); whole.set(program)
    /** Addresses count in words of two bytes, the low half first */
    const goTo = (at: number) => ask(cable, [ADDRESS, at >> 1 & 0xff, at >> 9])
    check(); touched()
    for (let i = 0; i < pages; i++) {
      check(); tell({ phase: 'write', part: i / pages })
      await goTo(i * PAGE); await ask(cable, [WRITE, 0, PAGE, FLASH, ...whole.subarray(i * PAGE, (i + 1) * PAGE)])
    }
    for (let i = 0; i < pages; i++) {
      check(); tell({ phase: 'check', part: i / pages })
      await goTo(i * PAGE); if ((await ask(cable, [READ, 0, PAGE, FLASH], PAGE)).some((b, j) => b !== whole[i * PAGE + j])) throw new UsbError('differs')
    }
    // The program is on the board. A lost answer to the goodbye changes nothing.
    await ask(cable, [LEAVE]).catch(() => {})
  } catch (e) { throw awake && e instanceof UsbError && e.why === 'silent' ? new UsbError('lost') : e } finally { await cable.close() }
}
