import fs from 'node:fs'
import type { PinDrive } from '../../src/sim/board/types'
import { createUno, type Uno } from '../../src/sim/board/uno'

export const MS = 16_000, US = 16

export function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(0x8000).fill(0xff)
  let end = 0
  for (const line of hex.split(/\r?\n/)) {
    if (line.slice(7, 9) !== '00') continue
    const length = parseInt(line.slice(1, 3), 16), at = parseInt(line.slice(3, 7), 16)
    for (let i = 0; i < length; i++) out[at + i] = parseInt(line.slice(9 + i * 2, 11 + i * 2), 16)
    end = Math.max(end, at + length)
  }
  return out.slice(0, end)
}
export const program = (name: string) => hexToBytes(fs.readFileSync(new URL(`fixtures/${name}.hex`, import.meta.url), 'utf8'))

export interface Edge { cycle: number; high: boolean; mode: PinDrive['mode'] }
export interface Bench {
  uno: Uno
  edges: Record<string, Edge[]>
  text: string
  serial: { byte: number; cycle: number }[]
  reads: { pin: string; cycle: number }[]
  volts: Record<string, number>
  /** Something the outside world does at a cycle */
  at(cycle: number, what: () => void): void
  onPin?: (pin: string, drive: PinDrive, cycle: number) => void
  run(ms: number): void
}

/** A board on a bench: records everything it does and plays timed events to it */
export function bench(name: string | Uint8Array): Bench {
  const events: { cycle: number; what: () => void }[] = []
  const b: Bench = {
    edges: {}, text: '', serial: [], reads: [], volts: {},
    uno: createUno({
      onPin(pin, drive, cycle) { (b.edges[pin] ??= []).push({ cycle, ...drive }); b.onPin?.(pin, drive, cycle) },
      readVolts(pin, cycle) { b.reads.push({ pin, cycle }); return b.volts[pin] ?? 0 },
      onSerial(byte, cycle) { b.serial.push({ byte, cycle }); b.text += String.fromCharCode(byte) },
    }),
    at(cycle, what) { events.push({ cycle, what }); events.sort((x, y) => x.cycle - y.cycle); b.uno.stop() },
    run(ms) {
      const end = b.uno.cycle + ms * MS
      while (b.uno.cycle < end) {
        while (events.length && events[0].cycle <= b.uno.cycle) events.shift()!.what()
        b.uno.runUntil(Math.min(end, events[0]?.cycle ?? end))
      }
    },
  }
  b.uno.load(typeof name === 'string' ? program(name) : name)
  return b
}

/** Share of time high and frequency of a pin, over whole periods between two cycles */
export function wave(edges: Edge[], from: number, to: number) {
  const rises = edges.filter((e, i) => e.high && !edges[i - 1]?.high && e.cycle >= from && e.cycle < to)
  if (rises.length < 2) {
    const before = edges.filter(e => e.cycle <= from).at(-1)
    return { duty: before?.high ? 1 : 0, hz: 0, changes: edges.filter(e => e.cycle > from && e.cycle < to).length }
  }
  const a = rises[0].cycle, z = rises.at(-1)!.cycle
  let on = 0
  edges.forEach((e, i) => { if (e.high && e.cycle >= a && e.cycle < z) on += edges[i + 1].cycle - e.cycle })
  return { duty: on / (z - a), hz: (rises.length - 1) * 16e6 / (z - a), changes: rises.length * 2 }
}
/** Lengths in microseconds of every completed high pulse */
export const pulses = (edges: Edge[]) => edges.flatMap((e, i) => (e.high && edges[i + 1] ? [(edges[i + 1].cycle - e.cycle) / US] : []))
