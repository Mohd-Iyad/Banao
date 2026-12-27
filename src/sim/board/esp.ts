// The stand-in chip for the ESP boards: the same instructions as the Uno, with room for bigger programs, and pins that work like an ESP's.
// The program talks to the pins through a few registers of our own. Their addresses are also in src/compiler/headers/esp.ts.
import { callerLine } from './caller'
import { AVREEPROM, AVRIOPort, AVRTWI, CPU, EEPROMMemoryBackend, portBConfig, portDConfig, twiConfig } from 'avr8js'
import { type EspBoard, is32 } from '../../compiler/boards'
import { joinBus } from './bus'
import { createCore, type Core, roomOf } from './core'
import { espNumber, espPin, SPECS } from './specs'
import { createTimers } from './timer'
import type { Board, BoardHost, PinDrive } from './types'
import { createUsart, type Usart } from './usart'

const HZ = 16_000_000, FLASH_BYTES = 0x20000, RAM_END = 0xfeff
const PIN = 0xd0, MODE = 0xd1, OUT = 0xd2, IN = 0xd3, MEASURE = 0xd4, LOW_BYTE = 0xd5, HIGH_BYTE = 0xd6, LISTEN = 0xd8, WHO = 0xd9, RESTART = 0xda, DAC = 0xdb, SDA = 0xdc, SCL = 0xdd, RADIO = 0xde
const PERIOD = 0xe0, HIGH_FOR = 0xe4, LASTS = 0xe8, PULSE = 0xec
/** Flag and switch of the pin interrupt, and its place in the table (SPM_READY, which nothing else uses) */
const FLAG = 0xed, ALLOW = 0xee, VECTOR = 0x32
/** Alarms arrive like changes of pins 40 to 47, which do not exist. 0 is off, 1 is once, 2 is again and again. */
const ALARM = 0xef, FIRST_ALARM = 64, ALARMS = 8
/** Web pages: words go out, an order (1 open a page, 2 answer a visitor, 3 forget the page), how the page is doing (0 none, 1 waiting, 2 here), is there a visitor, the page, the visitor */
const NET_OUT = 0xf0, NET_DO = 0xf1, NET_PAGE = 0xf2, NET_VISIT = 0xf3, NET_READ = 0xf4, NET_READ_VISIT = 0xf5, NET_MESSAGE = 0xf6, NET_READ_MESSAGE = 0xf7
/** Longest answer of the board, and most visitors that wait */
const MOST_OUT = 60_000, MOST_VISITS = 8, MOST_MAIL = 32
/** What EEPROM and Preferences keep when the board is reset */
const LASTING_BYTES = 4096
const CHANGE = 1, FALLING = 2, RISING = 3
const MODES = ['input', 'output', 'pullup', 'pulldown'] as const
type Timer = () => void

interface Pin { id: string; n: number; mode: typeof MODES[number]; high: boolean; volts?: number; level: boolean; listen: number; /** Clock events of the repeating pulse */ job: { next: Timer | null; end: Timer | null } | null }
interface Chip { cpu: CPU; core: Core; usart: Usart; pins: (Pin | undefined)[]; wire: [number, number]; /** An input pin sees a new level */ changed(p: Pin): void; net(what: 1 | 2 | 4, bytes: Uint8Array): void; /** Other pins are looked at */ look(): void; drive(p: Pin): PinDrive }
export interface Esp extends Board { /** Pin ids the program uses for the two-wire bus */ readonly wire: [sda: string, scl: string]; stop(): void }

export function createEsp(type: EspBoard, host: BoardHost): Esp {
  const flash = new Uint16Array(FLASH_BYTES / 2).fill(0xffff), ids = SPECS[type].pins, numberOf = (id: string) => espNumber(type, id), top = is32(type) ? 4095 : 1023
  const names = new Map(ids.map(id => [numberOf(id), id])), levels = new Map<string, boolean>()
  /** The serial port sends on this pin */
  const sender = type === 'esp32s3' ? 43 : type === 'esp32c3' ? 21 : 1
  let bits = false, twoWire = false, running = false, dataEnd = 0, stopped = false, again = false, lasting = new EEPROMMemoryBackend(LASTING_BYTES)
  let chip = build(0)

  function build(cycle: number): Chip {
    const cpu = new CPU(flash, 0x10000 - 0x100), { data, writeHooks, readHooks } = cpu
    cpu.SP = RAM_END; cpu.cycles = cycle; cpu.reset = () => restart()
    // The Uno's timers are there for millis() and delay(). Their pins lead nowhere.
    createTimers(cpu, new AVRIOPort(cpu, portBConfig), new AVRIOPort(cpu, portDConfig))
    /** What the serial port and the two-wire bus do with their pins now */
    const over = new Map<number, PinDrive>(), put = (n: number, d: PinDrive | null) => { if (d) over.set(n, d); else over.delete(n); const p = pins[n]; if (p) tell(p) }
    const rest = () => put(sender, bits && usart.sending ? { mode: 'output', high: true } : null)
    const usart: Usart = createUsart(cpu, byte => host.onSerial(byte, cpu.cycles), () => rest(), undefined, high => { if (bits) put(sender, { mode: 'output', high }) }, () => !bits), twi = new AVRTWI(cpu, twiConfig, HZ); new AVREEPROM(cpu, lasting)
    joinBus(cpu, twi, host, { get on() { return twoWire }, set(sda, scl) { [sda, scl].forEach((high, i) => put(wire[i], !twoWire || sda && scl ? null : high ? { mode: 'pullup', high: true } : { mode: 'output', high: false })) } })
    const pins: (Pin | undefined)[] = []; for (const id of ids) pins[numberOf(id)] = { id, n: numberOf(id), mode: 'input', high: false, level: levels.get(id) ?? false, listen: 0, job: null }
    const wire: [number, number] = type === 'esp32' ? [21, 22] : type === 'esp8266' ? [4, 5] : [8, 9], changed: number[] = []
    const interrupt = { address: VECTOR, flagRegister: FLAG, flagMask: 1, enableRegister: ALLOW, enableMask: 1 }
    data[ALLOW] = 1
    const u32 = (at: number) => (data[at] | data[at + 1] << 8 | data[at + 2] << 16 | data[at + 3] << 24) >>> 0
    const now = () => pins[data[PIN]]
    const drive = (p: Pin) => over.get(p.n) ?? driveOf(p), tell = (p: Pin) => host.onPin(p.id, drive(p), cpu.cycles)
    const quiet = (p: Pin) => { if (!p.job) return; if (p.job.next) cpu.clearClockEvent(p.job.next); if (p.job.end) cpu.clearClockEvent(p.job.end); p.job = null }
    const hook = (at: number, what: (value: number) => void) => { writeHooks[at] = value => { data[at] = value; what(value); return true } }

    hook(MODE, m => {
      const p = now(); if (!p) return; const can = espPin(type, p.n), want = MODES[m] ?? 'input'
      if (want === 'output' && !can.output) { host.onCannot?.(p.id, 'output'); return }
      const mode = (want === 'pullup' || want === 'pulldown') && !can.pulls ? 'input' : want
      if (mode !== 'output') quiet(p); if (p.mode === mode && p.volts === undefined) return
      p.mode = mode; p.volts = undefined; tell(p)
    })
    hook(OUT, v => { const p = now(); if (!p) return; quiet(p); const was = p.high; p.high = v !== 0; if (p.volts !== undefined) p.volts = undefined; else if (was === p.high) return; if (p.mode === 'output') tell(p) })
    readHooks[IN] = () => { const p = now(); return !p ? 0 : p.mode === 'output' ? +p.high : +p.level }
    hook(MEASURE, () => {
      const p = now(); let v = 0
      if (p && espPin(type, p.n).analog) { if (espPin(type, p.n).radio && data[RADIO]) host.onCannot?.(p.id, 'radio'); else v = Math.max(0, Math.min(top, Math.floor(host.readVolts(p.id, cpu.cycles) / 3.3 * (top + 1) + 1e-4))) }
      else if (p) host.onCannot?.(p.id, 'analog')
      data[LOW_BYTE] = v & 255; data[HIGH_BYTE] = v >> 8
    })
    hook(DAC, v => { const p = now(); if (!p) return; quiet(p); p.mode = 'output'; p.volts = v / 255 * 3.3; p.high = v > 127; tell(p) })
    hook(PULSE, () => {
      const p = now(); if (!p) return; quiet(p)
      if (!espPin(type, p.n).output) { host.onCannot?.(p.id, 'output'); return }
      const period = u32(PERIOD), high = Math.min(u32(HIGH_FOR), period), ms = u32(LASTS), set = (h: boolean) => { if (p.high === h && p.mode === 'output' && p.volts === undefined) return; p.high = h; p.mode = 'output'; p.volts = undefined; tell(p) }
      if (!period || !high) return set(false); if (high === period) return set(true)
      const job: NonNullable<Pin['job']> = p.job = { next: null, end: null }; set(true)
      // Each edge is timed from the one before, so the pulse never drifts
      const go = (up: boolean) => { const what = () => { if (p.job !== job) return; set(up); go(!up) }; job.next = what; cpu.addClockEvent(what, up ? period - high : high) }
      go(false)
      if (ms) { job.end = () => { quiet(p); set(false) }; cpu.addClockEvent(job.end, ms * (HZ / 1000)) }
    })
    hook(LISTEN, how => { const p = now(); if (p) p.listen = how })
    const tellChange = (n: number) => { if (changed.length < 64) changed.push(n); cpu.setInterruptFlag(interrupt) }
    readHooks[WHO] = () => changed.shift() ?? 255
    const alarms: (Timer | null)[] = Array(ALARMS).fill(null)
    hook(ALARM, how => {
      const i = data[PIN] - FIRST_ALARM, wait = Math.max(200, u32(PERIOD)); if (!(i >= 0 && i < ALARMS)) return
      if (alarms[i]) cpu.clearClockEvent(alarms[i]!); alarms[i] = null; if (!how) return
      // One that nobody has answered yet does not pile up
      const ring: Timer = () => { if (how === 2) cpu.addClockEvent(ring, wait); else alarms[i] = null; if (!changed.includes(FIRST_ALARM + i)) tellChange(FIRST_ALARM + i) }
      alarms[i] = ring; cpu.addClockEvent(ring, wait)
    })
    hook(RESTART, () => restart()); hook(SDA, n => { wire[0] = n }); hook(SCL, n => { wire[1] = n })
    let netOut: number[] = [], state = 0, page: Uint8Array | null = null, read = 0; const visits: { bytes: Uint8Array; at: number }[] = [], mail: { bytes: Uint8Array; at: number }[] = []
    hook(NET_OUT, v => { if (netOut.length < MOST_OUT) netOut.push(v) })
    hook(NET_DO, what => {
      const bytes = Uint8Array.from(netOut); netOut = []
      if (what === 1) { page = null; read = 0; state = host.onNet ? 1 : 0; host.onNet?.(1, bytes) } else if (what === 2) host.onNet?.(2, bytes); else if (what === 4) host.onMessage?.(bytes); else { state = 0; page = null }
    })
    readHooks[NET_PAGE] = () => state; readHooks[NET_VISIT] = () => +!!visits.length
    readHooks[NET_READ] = () => page?.[read++] ?? 0
    const next = (list: typeof visits) => () => { const v = list[0], b = v?.bytes[v.at++] ?? 0; if (v && v.at >= v.bytes.length) list.shift(); return b }
    readHooks[NET_READ_VISIT] = next(visits); readHooks[NET_MESSAGE] = () => +!!mail.length; readHooks[NET_READ_MESSAGE] = next(mail)
    return {
      net(what, bytes) { if (what === 1) { if (state === 1) { page = bytes; read = 0; state = 2 } } else { const list = what === 4 ? mail : visits; if (list.length < (what === 4 ? MOST_MAIL : MOST_VISITS)) list.push({ bytes, at: 0 }) } },
      cpu, core: createCore(cpu, undefined, { end: dataEnd, full: () => host.onFull?.() }), usart, pins, wire, drive,
      look() { if (!twoWire) for (const n of wire) if (over.has(n)) put(n, null); rest() },
      changed(p) { if (p.listen === CHANGE || p.listen === (p.level ? RISING : FALLING)) tellChange(p.n) },
    }
  }
  const driveOf = (p: Pin): PinDrive => p.mode === 'output' ? { mode: 'output', high: p.high, ...(p.volts === undefined ? {} : { volts: p.volts }) } : { mode: p.mode, high: p.mode === 'pullup' }
  const report = () => { for (const p of chip.pins) if (p) host.onPin(p.id, chip.drive(p), chip.cpu.cycles) }
  function restart() { again = true; if (running) chip.core.stop(); else rebuild() }
  function rebuild() { again = false; chip = build(chip.cpu.cycles); report() }

  return {
    hz: HZ, pins: ids,
    get cycle() { return chip.cpu.cycles },
    caller: lineAt => callerLine(chip.cpu, chip.cpu.data.length - 1, lineAt),
    get pc() { return chip.cpu.pc * 2 },
    get wire() { return chip.wire.map(n => names.get(n) ?? '') as [string, string] },
    load(program, end = 0) { dataEnd = end; chip.core.stop(); const bytes = new Uint8Array(flash.buffer); bytes.fill(0xff); bytes.set(program.subarray(0, FLASH_BYTES)); lasting = new EEPROMMemoryBackend(LASTING_BYTES); chip = build(0); report() },
    reset: restart,
    runUntil(cycle) { stopped = false; running = true; try { while (!stopped && chip.cpu.cycles < cycle) { chip.core.run(cycle); if (again) rebuild() } } finally { running = false } },
    stop() { stopped = true; chip.core.stop() },
    setLevel(id, high) {
      if (levels.get(id) === high) return; levels.set(id, high)
      const p = chip.pins[numberOf(id)]; if (!p) return; p.level = high; chip.changed(p)
    },
    serialIn(bytes) { chip.usart.receive(bytes) },
    room: heap => roomOf(chip.cpu, heap),
    netIn(what, bytes) { chip.net(what, bytes) },
    show(looked, wired) { const id = names.get(sender)!, b = looked.has(id) || wired.has(id), t = chip.wire.some(n => looked.has(names.get(n) ?? '')); if (b === bits && t === twoWire) return; bits = b; twoWire = t; chip.look() },
  }
}
