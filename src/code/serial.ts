export const MOST_LINES = 2000, LONGEST = 500, MOST_POINTS = 300, MOST_SERIES = 4
/** The store keeps this much text, so the first line of a full text is probably cut */
const FULL = 20000

/** Lines to show, newest last. A line that is still being printed counts. */
export function toLines(text: string, most = MOST_LINES, cut = text.length >= FULL): string[] {
  const lines = text.replace(/\r/g, '').split('\n')
  if (lines.at(-1) === '') lines.pop()
  if (cut && lines.length > 1) lines.shift()
  return lines.length > most ? lines.slice(-most) : lines
}

export interface Reading { name: string; value: number }
const NUM = '-?\\d+(?:\\.\\d+)?'
const UNIT = '(?:\\s*(?:°\\s?[CF]|%|(?:C|F|cm|mm|m|V|mV|A|mA|us|ms|s|Hz|lux|ohm|ohms|deg|degrees|percent)(?![\\w:=])))?'
const LABELLED = new RegExp(`([A-Za-z_][\\w ]*?)\\s*[:=]\\s*(${NUM})${UNIT}`, 'g')
const ONLY = new RegExp(`^${NUM}(?:[\\s,;]+${NUM})*[\\s,;]*$`)
const SENTENCE = new RegExp(`^([A-Za-z_][A-Za-z_ ]*?)\\s+(${NUM})\\s*[^\\s\\d]{0,4}$`)

/** Numbers in one printed line: "512", "512, 300", "light:512 temp:23.5" or "Distance: 12 cm". Other text gives none. */
export function readings(line: string): Reading[] {
  const s = line.trim(); if (s.length > 200 || !/\d/.test(s)) return []
  if (ONLY.test(s)) return s.split(/[\s,;]+/).filter(Boolean).map((v, i, all) => ({ name: all.length > 1 ? `Number ${i + 1}` : '', value: Number(v) }))
  const found = [...s.matchAll(LABELLED)]; if (found.length) return found.map(m => ({ name: m[1].trim(), value: Number(m[2]) }))
  const one = SENTENCE.exec(s)
  return one ? [{ name: one[1], value: Number(one[2]) }] : []
}

/** The last number of the last finished line that has one */
export const lastNumber = (text: string): number | null => lastReadings(text).at(-1)?.value ?? null
/** All the numbers of the last finished line that has any */
export function lastReadings(text: string): Reading[] {
  const end = text.lastIndexOf('\n'), part = end >= 0 ? text.slice(Math.max(0, end - 4000), end) : text.slice(-100).replace(text.length > 100 ? /^\S*|\S*$/g : /\S*$/, '')
  const lines = part.split('\n')
  for (let i = lines.length - 1; i >= 0; i--) { const r = readings(lines[i]); if (r.length) return r }
  return []
}

export interface Series { name: string; points: [x: number, value: number][] }
/** One line on the graph for each name, from the last lines that have numbers. x counts those lines. */
export function toSeries(text: string, most = MOST_POINTS): { series: Series[]; count: number } {
  const rows: Reading[][] = [], first = text.length >= FULL ? text.indexOf('\n') + 1 : 0
  // Backwards from the last finished line, so a long text costs no more than a short one
  for (let end = text.lastIndexOf('\n'); end >= first && rows.length < most;) {
    const start = end ? text.lastIndexOf('\n', end - 1) + 1 : 0, r = readings(text.slice(start, end)); if (r.length) rows.push(r)
    end = start - 1
  }
  rows.reverse()
  const by = new Map<string, Series>()
  rows.forEach((row, x) => { for (const { name, value } of row) { let s = by.get(name); if (!s) by.set(name, s = { name, points: [] }); s.points.push([x, value]) } })
  return { series: [...by.values()], count: rows.length }
}

export interface Axis { lo: number; hi: number; ticks: number[] }
/** Range of the graph with up to five round values. Starts at 0 when the data is not far from it. */
export function axis(lo: number, hi: number): Axis {
  if (lo >= 0 && lo < hi * 0.6) lo = 0
  if (hi <= 0 && hi > lo * 0.6) hi = 0
  if (hi === lo) { const d = Math.abs(hi) * 0.1 || 1; lo -= d; hi += d }
  const rough = (hi - lo) / 4.5, ten = 10 ** Math.floor(Math.log10(rough)), step = [1, 2, 2.5, 5, 10].find(m => m * ten >= rough)! * ten
  const ticks: number[] = []
  for (let i = Math.ceil(lo / step - 1e-9); i <= hi / step + 1e-9; i++) ticks.push(Number((i * step).toPrecision(12)))
  return { lo, hi, ticks }
}
/** Keeps the old range while the data still fits it well, so the graph does not jump about */
export function steadyAxis(old: Axis | null, lo: number, hi: number): Axis {
  return old && lo >= old.lo && hi <= old.hi && hi - lo > (old.hi - old.lo) * 0.4 ? old : axis(lo, hi)
}
