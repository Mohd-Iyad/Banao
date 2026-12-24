// A real Uno without the hardware: the chip of avr8js, with the starter program that Arduino puts on real boards (tests/usb/boot),
// its flash memory, its watchdog, its serial port with the right speed, and the reset wire of the USB cable.
import { avrInstruction, AVRIOPort, AVRTimer, CPU, portBConfig, timer0Config } from 'avr8js'
import type { SerialPort } from '../../src/usb/port'

const MHZ = 16e6, SPMCSR = 0x57, WDTCSR = 0x60, UCSRA = 0xc0, UBRR = 0xc4, UDR = 0xc6, MCUSR = 0x54
export class Board {
  flash = new Uint16Array(0x4000).fill(0xffff)
  bytes = new Uint8Array(this.flash.buffer)
  cpu!: CPU; led!: AVRIOPort
  /** Bytes on their way to the chip, and those it has not read. It can keep three. */
  private coming: { at: number; byte: number }[] = []; private inbox: number[] = []
  private page = new Uint16Array(64).fill(0xffff); private flashBusy = 0; private wdt = 0; private wdtLeft = 0
  now = 0; heard: (byte: number) => void = () => {}; wire = 0; pagesWritten = 0
  /** This bit of this byte is broken: always 0 */
  broken: number | null = null
  private start: number
  constructor(boot: Uint8Array, start: number) { this.start = start; this.bytes.set(boot.subarray(start), start); this.restart(2) }

  restart(cause: number) {
    const cpu = this.cpu = new CPU(this.flash, 2048), base = this.now
    cpu.pc = this.start >> 1; cpu.data[MCUSR] = cause; this.inbox = []; this.wdt = 0; this.flashBusy = 0
    new AVRTimer(cpu, timer0Config); this.led = new AVRIOPort(cpu, portBConfig)
    cpu.readHooks[UCSRA] = () => 0x60 | (this.inbox.length ? 0x80 : 0) | cpu.data[UCSRA] & 2
    cpu.readHooks[UDR] = () => this.inbox.shift() ?? 0
    cpu.writeHooks[UDR] = v => { this.heard(this.speedFits() ? v : v ^ 0x5a); return true }
    cpu.writeHooks[WDTCSR] = v => { this.wdt = v & 8 ? (2048 << (v & 7 | v >> 2 & 8)) * 125 : 0; this.wdtLeft = cpu.cycles + this.wdt; return false }
    cpu.readHooks[SPMCSR] = () => cpu.cycles < this.flashBusy ? 1 : 0
    this.offset = base
  }
  private offset = 0
  private speedFits() { const d = this.cpu.data, own = MHZ / ((d[UCSRA] & 2 ? 8 : 16) * ((d[UBRR] | d[UBRR + 1] << 8) + 1)); return Math.abs(own / this.wire - 1) < .04 }
  hear(bytes: Uint8Array) { for (const byte of bytes) this.coming.push({ at: Math.max(this.now, this.coming.at(-1)?.at ?? 0) + 10 * MHZ / this.wire, byte }) }

  private spm() {
    const { data, cycles } = this.cpu, z = data[30] | data[31] << 8, what = data[SPMCSR] & 0x1f, page = z >> 7 << 6
    if (what === 1) this.page[z >> 1 & 63] = data[0] | data[1] << 8
    else if (what === 3) { this.flash.fill(0xffff, page, page + 64); this.flashBusy = cycles + MHZ * .0037 }
    else if (what === 5) { this.pagesWritten++; this.page.forEach((w, i) => { this.flash[page + i] &= w }); this.page.fill(0xffff); this.flashBusy = cycles + MHZ * .0037; if (this.broken !== null) this.bytes[this.broken] &= 0xfe }
  }
  run(ms: number) {
    for (const end = this.now + ms * MHZ / 1000; this.now < end;) {
      const { cpu } = this, op = this.flash[cpu.pc]
      while (this.coming.length && this.coming[0].at <= this.now) { const { byte } = this.coming.shift()!; if (this.inbox.length < 3) this.inbox.push(this.speedFits() ? byte : byte ^ 0xa5) }
      if (op === 0x95e8) this.spm()
      if (op === 0x95a8) this.wdtLeft = cpu.cycles + this.wdt
      avrInstruction(cpu); cpu.tick(); this.now = this.offset + cpu.cycles
      if (this.wdt && cpu.cycles > this.wdtLeft) this.restart(8)
    }
  }
  get inStarter() { return this.cpu.pc >= this.start >> 1 }
}

/** The board on a USB cable, as the browser shows it. It is as strict as a browser: no closing while somebody still reads or writes. */
export function plug(board: Board, info = { usbVendorId: 0x2341, usbProductId: 0x0043 }) {
  let out: ReadableStreamDefaultController<Uint8Array> | null = null, ready = false, there = true, open = false
  const no = (name: string) => { throw new DOMException(name, name) }
  const listen = () => new ReadableStream<Uint8Array>({ start(c) { out = c }, cancel() { out = null } })
  const port = {
    readable: null as ReadableStream<Uint8Array> | null, writable: null as WritableStream<Uint8Array> | null, taken: false,
    get isOpen() { return open },
    async open({ baudRate }: { baudRate: number }) {
      if (open) no('InvalidStateError'); if (!there || port.taken) no('NetworkError')
      open = true; board.wire = baudRate; port.readable = listen()
      port.writable = new WritableStream({ write(b) { if (!there) no('NetworkError'); board.hear(b) } })
    },
    async close() { if (!open) no('InvalidStateError'); if (port.readable?.locked || port.writable?.locked) throw new TypeError('locked'); open = false; out = null; port.readable = port.writable = null },
    async setSignals(s: { dataTerminalReady: boolean }) { if (!open || !there) no('NetworkError'); if (s.dataTerminalReady && !ready) board.restart(2); ready = s.dataTerminalReady },
    getInfo: () => info,
    unplug() { there = false; const c = out; out = null; port.readable = port.writable = null; c?.error(new DOMException('The device has been lost.', 'NetworkError')) },
    /** Noise on the wire: the browser breaks the stream and gives a new one */
    noise() { const c = out; port.readable = listen(); c?.error(new DOMException('Framing', 'FramingError')) },
  }
  board.heard = b => out?.enqueue(Uint8Array.of(b))
  return port satisfies SerialPort
}
