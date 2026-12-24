// One upload from start to end: choose the port, build the code, send it. It goes on while its window is closed.
import { signal } from '@preact/signals'
import { code, compiler, project } from '../app/store'
import { compile, preloadCompiler } from '../compiler/client'
import { boardType } from '../parts/boards'
import { cableOf, choosePort, otherBoard, type SerialPort } from './port.ts'
import { flash, type Told, UsbError, type Why } from './stk500.ts'

export type Upload = { phase: 'choose' | 'build' | 'done' } | Told
  /** `half`: the board has only a part of the new program */
  | { phase: 'failed'; say: string; help: string[]; half?: boolean; /** Offer the list with every port */ all?: boolean }
export const upload = signal<Upload | null>(null)
export const uploading = () => !!upload.value && upload.value.phase !== 'done' && upload.value.phase !== 'failed'
let stop = new AbortController()
export const stopUpload = () => stop.abort()

const OTHER_CABLE = 'Try another USB cable or another USB port.'
const SAY: Record<Why, [string, ...string[]]> = {
  busy: ['The port could not be opened.', 'Close the Arduino IDE and every other program or tab that uses the board.', 'Then pull the USB cable out, put it back in, and try again.'],
  gone: ['The connection to the board is gone.', 'Is the USB cable still in? Push it in on both sides.', OTHER_CABLE],
  silent: ['The board does not answer.', 'Take the wires off pins 0 and 1. The USB cable uses those pins too.', 'Is it an Uno or a Nano? Other boards need the Arduino IDE.', 'Maybe it was another port in the list. Try again and choose that one.', 'Close the Serial Monitor, if it is open.'],
  lost: ['The board stopped answering.', 'Leave the cable and the wires still, and try again.', OTHER_CABLE],
  chip: ['This board has another chip than an Uno or a Nano.', 'Nothing on it was changed. Use the Arduino IDE for this board.'],
  big: ['The program is too big for this board.', 'Nothing on it was changed. Make the code shorter, or use fewer libraries.'],
  differs: ['The program did not arrive correctly.', 'Try again.', OTHER_CABLE],
  stopped: ['You stopped the upload.'],
}

export async function startUpload(all = false) {
  if (uploading()) return
  const fail = (say: string, help: string[] = [], more: { half?: boolean; all?: boolean } = {}) => { upload.value = { phase: 'failed', say, help, ...more } }
  stop = new AbortController(); upload.value = { phase: 'choose' }
  // The browser shows its list only straight after a click, so this comes first
  let port: SerialPort
  try { port = await choosePort(all) } catch (e) {
    return (e as Error).name === 'SecurityError' ? fail('This page may not use the USB port.', ['Open Banao in a browser tab of its own and try again.'])
      : fail('No board was chosen.', ['Is the board plugged in, and is its ON light lit?', 'Some USB cables can only charge. Try another one.', ...all ? [] : ['Is your board missing from the list? Click Show every port.']], { all: !all })
  }
  const other = otherBoard(port)
  if (other) return fail(`This is an ${other}.`, ['Banao can put programs only on an Uno or a Nano. Use the Arduino IDE for this board.'])

  upload.value = { phase: 'build' }
  if (compiler.value.phase === 'failed') preloadCompiler()
  const stopped = new Promise<null>(r => stop.signal.addEventListener('abort', () => r(null)))
  const made = await Promise.race([stopped, compile(code.value, boardType(project.value)).catch(() => null)])
  if (stop.signal.aborted) return fail(...said('stopped'))
  if (!made?.ok) return made && !made.problems.some(p => p.ours) ? fail('There is a mistake in the code.', ['Close this window and click Run. Banao then shows you where it is.'])
    : fail('The code could not be prepared.', ['Check the internet, then try again.'])

  let half = false
  try { await flash(cableOf(port), made.program.bytes, t => { upload.value = t }, stop.signal, () => { half = true }); upload.value = { phase: 'done' } }
  catch (e) { fail(...said(e instanceof UsbError ? e.why : 'lost'), { half }) }
}
const said = (why: Why): [string, string[]] => { const [say, ...help] = SAY[why]; return [say, help] }
