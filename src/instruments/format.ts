// Numbers for people: three digits that mean something, and the unit that keeps them short.
const PREFIX: Record<string, [by: number, sign: string][]> = {
  V: [[1, ''], [1e-3, 'm']], A: [[1, ''], [1e-3, 'm'], [1e-6, 'µ']], 'Ω': [[1e6, 'M'], [1e3, 'k'], [1, '']],
  s: [[1, ''], [1e-3, 'm'], [1e-6, 'µ']], Hz: [[1e6, 'M'], [1e3, 'k'], [1, '']], F: [[1e-3, 'm'], [1e-6, 'µ'], [1e-9, 'n'], [1e-12, 'p']], H: [[1, ''], [1e-3, 'm'], [1e-6, 'µ']],
}
/** Smaller than this is only noise in the calculation */
const FLOOR: Record<string, number> = { V: 5e-4, A: 1e-7, 'Ω': 0.01 }
export type Unit = 'V' | 'A' | 'Ω' | 's' | 'Hz' | 'F' | 'H'

const digits = (v: number, n: number) => { const s = v.toPrecision(n); return s.includes('e') ? String(+s) : s }
/** 0.01325 A -> "13.3 mA". `n` is how many digits to trust, at most 3. */
export function show(v: number, unit: Unit, n = 3): string {
  if (!Number.isFinite(v)) return '-'
  if (Math.abs(v) < (FLOOR[unit] ?? 1e-15)) return `0 ${unit}`
  const list = PREFIX[unit], round = +v.toPrecision(n), [by, sign] = list.find(([b]) => Math.abs(round) >= b * 0.999999) ?? list.at(-1)!
  return `${digits(round / by, n)} ${sign}${unit}`
}
/** For values people chose: 220 -> "220 Ω", 0.002 -> "2 ms" */
export const neat = (v: number, unit: Unit) => { const [n, u] = show(v, unit).split(' '); return `${+n} ${u}` }
/** Digits that can be trusted when the value may be off by this share */
export const trust = (share: number) => share < 0.005 ? 3 : share < 0.05 ? 2 : 1
export const percent = (share: number) => `${Math.round(share * 100)}%`
