// The USB port of the computer, through the browser (Web Serial: Chrome, Edge and others on a computer)
import { type Cable, pause, UsbError } from './stk500.ts'

/** The part of Web Serial that is used here. TypeScript does not know it yet. */
export interface SerialPort {
  readonly readable: ReadableStream<Uint8Array> | null
  readonly writable: WritableStream<Uint8Array> | null
  open(o: { baudRate: number; bufferSize?: number }): Promise<void>
  close(): Promise<void>
  setSignals(s: { dataTerminalReady: boolean; requestToSend: boolean }): Promise<void>
  getInfo(): { usbVendorId?: number; usbProductId?: number }
}
interface Serial { requestPort(o: { filters?: { usbVendorId: number }[] }): Promise<SerialPort> }
const serial = () => (navigator as { serial?: Serial }).serial
export const canUpload = () => !!serial()

/** Makers of the USB chips on Uno and Nano boards: Arduino (two numbers), CH340, FTDI, CP210x, PL2303 */
const MAKERS = [0x2341, 0x2a03, 0x1a86, 0x0403, 0x10c4, 0x067b]
/** The browser shows its own list, and the person chooses. `all`: also ports that do not look like an Arduino. */
export const choosePort = (all: boolean) => serial()!.requestPort(all ? {} : { filters: MAKERS.map(usbVendorId => ({ usbVendorId })) })

const OTHERS: Record<number, string> = { 0x0010: 'Arduino Mega', 0x0042: 'Arduino Mega', 0x0069: 'Uno R4', 0x006d: 'Uno R4', 0x1002: 'Uno R4', 0x8036: 'Arduino Leonardo', 0x8037: 'Arduino Micro' }
/** The name of a board that says by itself that it is no Uno or Nano */
export function otherBoard(port: SerialPort): string | null {
  const { usbVendorId: maker, usbProductId: kind } = port.getInfo()
  return maker === 0x2341 || maker === 0x2a03 ? OTHERS[kind!] ?? null : null
}

function within<T>(work: Promise<T>, ms: number): Promise<T> {
  return new Promise((done, no) => { const t = setTimeout(() => no(new UsbError('gone')), ms); work.then(done, no).finally(() => clearTimeout(t)) })
}

export function cableOf(port: SerialPort): Cable {
  let got: number[] = [], opened = false, closing = false, gone = false, news = () => {}, reading = Promise.resolve(), reader: ReadableStreamDefaultReader<Uint8Array> | null = null
  /** At a wrong speed the stream breaks and the port gives a new one. No new one: the cable came out. */
  async function read() {
    for (let old: unknown = null; port.readable && port.readable !== old && !closing;) {
      old = port.readable; reader = port.readable.getReader()
      try { for (let r; !(r = await reader.read()).done;) { for (const b of r.value) got.push(b); news() } } catch { /* the next stream, if there is one */ } finally { reader.releaseLock() }
    }
    gone = !closing; news()
  }
  return {
    async open(baudRate) {
      try { await port.open({ baudRate, bufferSize: 1024 }) } catch { throw new UsbError('busy') }
      opened = true; closing = gone = false; got = []; reading = read()
    },
    async reset() {
      const signal = (on: boolean) => port.setSignals({ dataTerminalReady: on, requestToSend: on }).catch(() => { throw new UsbError('gone') })
      // The board resets at the moment this wire is switched on. Its chip needs a tenth of a second to start.
      await signal(false); await pause(250); await signal(true); await pause(120)
    },
    async send(bytes) {
      const writer = port.writable?.getWriter(); if (!writer) throw new UsbError('gone')
      try { await within(writer.write(bytes), 3000) } catch { throw new UsbError('gone') } finally { writer.releaseLock() }
    },
    async take(count, ms) {
      const end = performance.now() + ms
      while (got.length < count) {
        const left = end - performance.now()
        if (gone) throw new UsbError('gone')
        if (left <= 0) throw new UsbError('silent')
        await new Promise<void>(r => { const t = setTimeout(r, left); news = () => { clearTimeout(t); r() } })
      }
      return Uint8Array.from(got.splice(0, count))
    },
    clear() { got = [] },
    async close() {
      if (!opened) return; opened = false; closing = true
      const end = async () => { await reader?.cancel().catch(() => {}); await reading; await port.close() }
      await within(end(), 2000).catch(() => {})
    },
  }
}
