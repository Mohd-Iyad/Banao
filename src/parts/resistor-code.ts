import { BANDS, GOLD, SILVER } from './palette'

const NAMES = ['black', 'brown', 'red', 'orange', 'yellow', 'green', 'blue', 'violet', 'grey', 'white']
export const BAND_COLOR: Record<string, string> = { ...Object.fromEntries(NAMES.map((n, i) => [n, BANDS[i]])), gold: GOLD, silver: SILVER }

/** The four stripes on a resistor: two digits, how many zeros, then gold for "within 5%" */
export function bandsOf(ohms: number): string[] {
  const safe = Math.min(99e9, Math.max(.1, ohms || .1)), [digits, power] = safe.toExponential(1).split('e'), zeros = Number(power) - 1
  return [NAMES[+digits[0]], NAMES[+digits[2]], zeros === -1 ? 'gold' : zeros === -2 ? 'silver' : NAMES[zeros], 'gold']
}

const short = (n: number) => String(Number(n.toPrecision(3)))
export const ohmsText = (ohms: number) => ohms >= 1e6 ? `${short(ohms / 1e6)} MΩ` : ohms >= 1000 ? `${short(ohms / 1000)} kΩ` : `${short(ohms)} Ω`
