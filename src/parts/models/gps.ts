// The GPS receiver: once a second it says place, speed and time in sentences of text (NMEA), 9600 bits a second
import type { Source } from '../../sim/circuit/types'
import type { Branch, Kit, MakeModel } from './types'
import { powered } from './power-check'

const BIT_US = 1e6 / 9600, SECOND = 1e6
const two = (n: number, places = 2) => String(n).padStart(places, '0')
export const sentence = (s: string) => { let c = 0; for (const x of s) c ^= x.charCodeAt(0); return `$${s}*${c.toString(16).toUpperCase().padStart(2, '0')}\r\n` }
/** 28.61 degrees is "2836.60000": degrees, then minutes */
const angle = (v: number, wide: number) => { const all = Math.round(Math.abs(v) * 60 * 1e5), min = all % (60 * 1e5); return two(Math.floor(all / (60 * 1e5)), wide) + (min / 1e5).toFixed(5).padStart(8, '0') }
export function words(at: Date, sky: boolean, lat: number, lng: number, kmh: number) {
  const time = `${two(at.getUTCHours())}${two(at.getUTCMinutes())}${two(at.getUTCSeconds())}.00`, day = `${two(at.getUTCDate())}${two(at.getUTCMonth() + 1)}${two(at.getUTCFullYear() % 100)}`
  if (!sky) return sentence('GPRMC,,V,,,,,,,,,,N') + sentence('GPGGA,,,,,,0,00,99.99,,,,,,')
  const place = `${angle(lat, 2)},${lat < 0 ? 'S' : 'N'},${angle(lng, 3)},${lng < 0 ? 'W' : 'E'}`
  return sentence(`GPRMC,${time},A,${place},${(kmh / 1.852).toFixed(3)},0.00,${day},,,A`) + sentence(`GPGGA,${time},${place},1,08,1.01,100.0,M,0.0,M,,`)
}

export const gps: MakeModel = () => {
  let kit: Kit, tx: Branch<Source>, live = false, job = 0, shines = false; const power = powered({ name: 'GPS receiver', min: 3, max: 5.5, signals: ['TX', 'RX'] })
  const sky = () => !!kit.control('sky')
  /** One bit after the other. The wire is only touched when it changes. */
  function talk(text: string, mine: number) {
    const start = kit.us, bit = (i: number) => { const b = i % 10; return b === 0 ? 0 : b === 9 ? 1 : text.charCodeAt((i - b) / 10) >> b - 1 & 1 }, all = text.length * 10
    const go = (i: number) => { if (mine !== job) return; tx.dev.volts = bit(i) ? 3.3 : 0; kit.touch(); let next = i + 1; while (next < all && bit(next) === bit(i)) next++; if (next < all) kit.after(start + next * BIT_US - kit.us, () => go(next)) }
    go(0)
  }
  const second = (mine: number) => kit.after(SECOND, () => { if (mine !== job) return; shines = sky() && !shines; if (kit.used('TX')) talk(words(new Date(kit.clock + kit.us / 1000), sky(), kit.control('lat'), kit.control('lng'), kit.control('kmh')), mine); second(mine) })
  return {
    build(k) { kit = k; tx = k.source('TX', 'GND', tx?.dev.volts ?? 3.3, 100); tx.dev.on = live; k.resistor('VCC', 'GND', 100); k.resistor('VCC', 'RX', 50_000) },
    react() { const ok = power.ok(kit); if (ok === live) return false; live = tx.dev.on = ok; tx.dev.volts = 3.3; shines = false; job++; if (ok) second(job); return true },
    tick(dt) { power.tick(kit, dt) },
    read: () => ({ on: live && shines, broken: power.broken }),
    main: () => tx,
    repair() { power.repair(); kit.touch() },
  }
}
