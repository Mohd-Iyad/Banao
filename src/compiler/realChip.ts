// A program for the simulated ESP32 or ESP8266: the compiler of the real board makes it, and the chip itself comes with it. Both only come when somebody asks.
import { headersOf, type Library, usedBy } from '../libraries/library'
import { type EspBoard, is32 } from './boards'
import type { AnyChip, Chip8266Files, ChipFiles, CodeProblem, Program } from './types'
import { realCheck, type RealResult } from './real'

/** Other ways to a memory card than SD.h: over wires that the card of Banao does not have, or with a library that is not here */
const STAND_IN = /^[ \t]*#[ \t]*include[ \t]*[<"](SD_MMC|SdFat)\.h[>"]/m
export const runsOnChip = (code: string, libs: Library[] = []) => { const h = STAND_IN.exec(code)?.[1]; return !h || libs.some(l => headersOf(l).includes(`${h}.h`)) }

/** The file that tools/esp32-chip/pack.mjs makes: five lengths of 4 bytes, then the five parts */
export async function openChip(file: Uint8Array): Promise<ChipFiles> {
  const v = new DataView(file.buffer, file.byteOffset); let at = 20
  const [chip, rom, boot, table, first] = [0, 1, 2, 3, 4].map(i => { const n = v.getUint32(i * 4, true); at += n; return file.slice(at - n, at) })
  return { module: await WebAssembly.compile(chip), rom, boot, table, first }
}
/** The file that tools/esp8266-chip/build.mjs makes: two lengths, then the chip and its practice Wi-Fi */
export async function open8266(file: Uint8Array): Promise<Chip8266Files> {
  const n = new DataView(file.buffer, file.byteOffset).getUint32(0, true), [chip, net] = await Promise.all([file.slice(8, 8 + n), file.slice(8 + n)].map(b => WebAssembly.compile(b)))
  return { chip, net }
}
const FILE: Record<EspBoard, string> = { esp32: 'chip.pack', esp8266: 'chip8266.pack', esp32s3: 'chip-esp32s3.pack', esp32c3: 'chip-esp32c3.pack' }, files = new Map<EspBoard, Promise<AnyChip>>()
async function load(board: EspBoard) {
  const r = await fetch(new URL(`esp/chip/v2/${FILE[board]}`, document.baseURI)); if (!r.ok || !r.body) throw new Error(`${FILE[board]}: ${r.status}`)
  const all = new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); return is32(board) ? openChip(all) : open8266(all)
}

/** The simulated chip of a board. It is downloaded once. */
export function chipFiles(board: EspBoard) { const mine = files.get(board) ?? load(board); files.set(board, mine); mine.catch(() => { if (files.get(board) === mine) files.delete(board) }); return mine }

export type ForChip = { app: NonNullable<Program['app']>; chip: AnyChip } | { problems: CodeProblem[] } | { failed: 'memory' | 'other' } | /** The real compiler here does not have this library, but the stand-in chip does */ { without: string }
let last: { code: string; board: EspBoard; libs: Library[]; app: NonNullable<Program['app']> } | null = null
/** The build that is under way. Who asks for the same program again waits for this one. */
let going: { code: string; board: EspBoard; libs: Library[]; got: number; hear: ((n: number) => void)[]; wanted: (() => boolean)[]; answer: Promise<RealResult> } | null = null
const sameLibs = (a: Library[], b: Library[]) => a.length === b.length && a.every((l, i) => l === b[i])
function build(code: string, board: EspBoard, libs: Library[], onBytes?: (n: number) => void, wanted: () => boolean = () => true) {
  const old = going; if (old && old.code === code && old.board === board && sameLibs(old.libs, libs) && old.wanted.some(w => w())) { if (onBytes) { old.hear.push(onBytes); onBytes(old.got) } old.wanted.push(wanted); return old.answer }
  const mine: NonNullable<typeof going> = { code, board, libs, got: 0, hear: onBytes ? [onBytes] : [], wanted: [wanted], answer: null! }; going = mine
  return mine.answer = realCheck(code, board, n => { mine.got = n; for (const h of mine.hear) h(n) }, () => mine.wanted.some(w => w()), libs).finally(() => { if (going === mine) going = null })
}
/** `onBytes` hears how much has arrived. The newest program is kept, so running it again needs no new build. */
export async function forChip(code: string, board: EspBoard, onBytes?: (n: number) => void, wanted?: () => boolean, all: Library[] = []): Promise<ForChip> {
  const libs = usedBy(code, all)
  const mine = chipFiles(board)
  if (last?.code !== code || last.board !== board || !sameLibs(last.libs, libs)) {
    const r = await build(code, board, libs, onBytes, wanted)
    if ('failed' in r) return r
    if (!r.ok) { const none = /^(\S+): No such file or directory$/.exec(r.problems[0].raw); return none ? { without: none[1] } : { problems: r.problems } }
    if (!r.app) return { failed: 'other' }
    last = { code, board, libs, app: r.app }
  }
  const { app } = last
  try { return { app, chip: await mine } } catch (e) { console.error('simulated board:', e); return { failed: 'other' } }
}
