// Numbers in plain words
export const amps = (a: number) => { const m = Math.abs(a) * 1000; return m >= 1000 ? `${(m / 1000).toFixed(1)} A` : m >= 10 ? `${Math.round(m)} mA` : `${m.toFixed(1)} mA` }
export const volts = (v: number) => `${(Math.abs(v) < 0.05 ? 0 : v).toFixed(1)} V`
export const watts = (w: number) => w >= 10 ? `${Math.round(w)} W` : `${w.toFixed(w < 1 ? 2 : 1)} W`
export const ohms = (r: number) => r >= 1e6 ? `${+(r / 1e6).toFixed(1)} MΩ` : r >= 1000 ? `${+(r / 1000).toFixed(1)} kΩ` : `${+r.toFixed(1)} Ω`

/** Something that warms up slowly, so a short peak does no harm. Returns the slow average. */
export function slow(seconds: number) {
  let x = 0
  return { get value() { return x }, add(v: number, dt: number) { return x += (v - x) * (1 - Math.exp(-dt / seconds)) }, clear() { x = 0 } }
}
export const clamp = (v: number, lo = 0, hi = 1) => v < lo ? lo : v > hi ? hi : v
