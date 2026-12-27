// Asks the compiler that the Arduino IDE uses for real ESP boards. It is large, so it only comes when somebody asks for it.
// tools/esp makes its files. Nothing it makes goes to a board: students learn that with the Arduino IDE.
import { type Library, usedBy } from '../libraries/library'
import type { EspBoard } from './boards'
import { brokenLibrary, explain, parseLog } from './explain'
import type { ChipMap, CodeProblem, Program } from './types'

/** Megabytes that the first check downloads. tests/compiler/real.test.ts keeps them true. */
export const REAL_SIZE: Record<EspBoard, number> = { esp32: 10, esp8266: 6, esp32s3: 9, esp32c3: 11 }
const BOARD: Record<EspBoard, string> = { esp32: 'esp32dev', esp8266: 'nodemcu', esp32s3: 'esp32-s3', esp32c3: 'esp32-c3' }

interface Size { flash: number; flashMax: number; ram: number; ramMax: number }
interface Answer { ok: boolean; log: string; size?: Size; /** The program, and what the simulated chip needs to know about it */ app?: Uint8Array; map?: ChipMap; missing?: { header: string; line: number | null }[] }
export type RealResult = { ok: true; size: Size; app?: Program['app'] } | { ok: false; problems: CodeProblem[] } | { failed: 'memory' | 'other' }
type Message = { got: number } | { failed: string } | Answer

/** From the answer of the real compiler to words for a student */
export function readAnswer(code: string, board: EspBoard, a: Answer): RealResult {
  if (a.ok && a.size) return { ok: true, size: a.size, ...(a.app && a.map && { app: { bytes: a.app, map: a.map } }) }
  const missing = (a.missing ?? []).map(({ header, line }): CodeProblem => ({ line: line ?? 1, title: `Line ${line ?? 1}: this check does not have ${header}.`, help: 'It may still be right. Look for it in the Library Manager of the Arduino IDE.', raw: `${header}: No such file or directory` }))
  if (missing.length) return { ok: false, problems: missing }
  const broken = brokenLibrary(code, a.log); if (broken) return { ok: false, problems: [broken] }
  const room = /region `(\w+)' overflowed by (\d+) bytes/.exec(a.log)
  if (room) return { ok: false, problems: [{ line: 1, title: 'This is too big for the real board.', help: `Make the lists and pictures in your code smaller. It is ${(+room[2]).toLocaleString('en')} bytes too much.`, raw: room[0] }] }
  const kinds = (p: CodeProblem): CodeProblem => { const f = /no matching function for call to '(min|max)\([\w ]+&{0,2}, [\w ]+&{0,2}\)'/.exec(p.raw)?.[1]; return f ? { line: p.line, title: `Line ${p.line}: ${f} gets two different kinds of number.`, help: `A real board wants the same kind twice. Put (int) in front of one of them, for example ${f}(a, (int)b).`, raw: p.raw } : p }
  const problems = explain(code, a.log, board).map(kinds); if (problems.length && !problems.some(p => p.title.startsWith('Banao could not understand'))) return { ok: false, problems }
  const first = parseLog(a.log)[0], line = first?.line ?? 1, raw = first?.text ?? a.log.trim().split('\n').at(-1) ?? ''
  return { ok: false, problems: [{ line, title: `The real compiler stops at line ${line}.`, help: 'Read what it says, and compare the line with an example of the library.', raw }] }
}

let worker: Worker | null = null, rest = 0
/** How long it stays for a next check. It holds about 200 MB, and small computers need them back soon. */
const STAY = ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) > 4 ? 60_000 : 10_000
const stop = () => { worker?.terminate(); worker = null }
let queue: Promise<unknown> = Promise.resolve()
/** `onBytes` hears how much has arrived. One check at a time: the next one waits, and is left out if nobody wants it any more. */
export function realCheck(code: string, board: EspBoard, onBytes: (n: number) => void, wanted = () => true, libs: Library[] = []): Promise<RealResult> {
  const mine = queue.then(() => wanted() ? check(code, board, onBytes, usedBy(code, libs)) : { failed: 'other' as const }); queue = mine; return mine
}
function check(code: string, board: EspBoard, onBytes: (n: number) => void, libs: Library[]): Promise<RealResult> {
  clearTimeout(rest); const w = worker ??= new Worker(new URL('esp/v1/worker.js', document.baseURI), { type: 'module' })
  return new Promise(done => {
    const end = (r: RealResult) => { if ('failed' in r) stop(); else rest = window.setTimeout(stop, STAY); done(r) }
    w.onmessage = ({ data }: MessageEvent<Message>) => { if ('got' in data) onBytes(data.got); else if ('failed' in data) { console.error('real ESP check:', data.failed); end({ failed: data.failed === 'memory' ? 'memory' : 'other' }) } else end(readAnswer(code, board, data)) }
    w.onerror = () => end({ failed: 'other' })
    w.postMessage({ board: BOARD[board], code, libs })
  })
}
