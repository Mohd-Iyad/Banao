// Uploads to the simulated board. Time is simulated too, so a slow computer changes nothing.
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, vi } from 'vitest'
import { readHex } from '../../src/compiler/elf'
import { cableOf } from '../../src/usb/port'
import { flash, type Told, UsbError } from '../../src/usb/stk500'
import { Board, plug } from './board'

const boot = (name: string) => readHex(readFileSync(new URL(`./boot/${name}.hex`, import.meta.url), 'latin1'))
export const uno = () => new Board(boot('optiboot_atmega328'), 0x7e00), oldNano = () => new Board(boot('ATmegaBOOT_168_atmega328'), 0x7800)
export const some = (n: number) => Uint8Array.from({ length: n }, (_, i) => i * 7 + (i >> 8))

beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] }) })
afterEach(() => { vi.useRealTimers() })

export async function upload(board: Board, program: Uint8Array, during: (t: Told, port: ReturnType<typeof plug>, stop: AbortController) => void = () => {}, port = plug(board)) {
  const stop = new AbortController(), told: string[] = []; let end: string | null = null, touched = false
  const work = flash(cableOf(port), program, t => { if (told.at(-1) !== t.phase) told.push(t.phase); during(t, port, stop) }, stop.signal, () => { touched = true })
  work.then(() => { end = 'done' }, e => { end = e instanceof UsbError ? e.why : String(e) })
  const from = board.now; while (!end) { board.run(1); await vi.advanceTimersByTimeAsync(1) }
  return { end, told, touched, open: port.isOpen, seconds: (board.now - from) / 16e6 }
}
