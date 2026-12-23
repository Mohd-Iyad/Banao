// Suggested part values, worked out from typical figures printed in public datasheets (one or two points on each curve).
import { VT } from './models'

/** Diode values from one known point: `volts` across the part at `amps` */
function fit(volts: number, amps: number, n: number, rs: number): { is: number; n: number; rs: number } {
  return { is: amps / (Math.exp((volts - amps * rs) / (n * VT)) - 1), n, rs }
}

export const LED = {
  red: fit(1.9, 0.015, 2, 3),
  yellow: fit(2.0, 0.015, 2, 4),
  green: fit(2.2, 0.015, 2.2, 5),
  blue: fit(3.1, 0.015, 3, 8),
  white: fit(3.1, 0.015, 3, 8),
}

export const DIODE = {
  /** 0.93 V at 1 A */
  '1N4007': fit(0.93, 1, 1.8, 0.03),
  /** 0.72 V at 10 mA */
  '1N4148': fit(0.72, 0.01, 1.75, 0.6),
  /** What is lost inside a voltage regulator, together with its transistor: 1.2 V at 10 mA, and 2 V at 1 A */
  regulator: fit(1.5, 1, 3, 0.03),
  /** What is lost between VCC and the output of a 555: 1.35 V at 10 mA, and 2.4 V at 200 mA */
  timer: fit(1.35, 0.01, 3, 4),
}

/** A half watt Zener diode. It has the volts in its name at 5 mA. */
const ZENER_OHMS = 4
export const zener = (volts: number) => ({ ...fit(0.75, 0.01, 1.75, ZENER_OHMS), vz: volts - 0.005 * ZENER_OHMS })

export const BJT = {
  '2N2222': { type: 'npn' as const, is: 1e-14, bf: 200, br: 4 },
  '2N2907': { type: 'pnp' as const, is: 1e-14, bf: 180, br: 4 },
  /** The last transistor inside a voltage regulator. It takes next to nothing from what steers it. */
  regulator: { type: 'npn' as const, is: 1e-14, bf: 1e8, br: 4 },
}

/** vth is a size, so it is positive for the P type too */
export const MOSFET = {
  /** Logic level: 0.025 ohm at 5 V on the gate, 0.022 ohm at 10 V */
  IRLZ44N: { type: 'n' as const, vth: 1.5, k: 50, rds: 0.0195 },
  /** Not logic level: 0.27 ohm at 10 V, but at 5 V it cannot pass more than about 3 A */
  IRF520: { type: 'n' as const, vth: 3.3, k: 2, rds: 0.19 },
  /** P type: 0.2 ohm at 10 V */
  IRF9540: { type: 'p' as const, vth: 3, k: 3, rds: 0.15 },
}

/** The output of an LM358 stops about 1.5 V below its + supply: set `headroom` on the part that opamp() returns */
export const OPAMP = { LM358: { gain: 1e5, headroom: 1.5 } }
