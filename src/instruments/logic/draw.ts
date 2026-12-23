import { DIVS } from '../scope/wave'
import { type Item, label, type Style, type Wave } from './decode'

/** Where a line of the picture stands, from the top of the screen. `band`: room above it for the boxes with letters. */
export interface Lane { line: number; top: number; h: number; band: number }
export const BAND = 24
export function lanes(shown: number[], boxes: number, h: number): Lane[] {
  const each = Math.min(58, (h - 8 - (shown.includes(boxes) ? BAND : 0)) / Math.max(1, shown.length)); let y = 6
  return shown.map(line => { const band = line === boxes ? BAND : 0, l = { line, top: y, h: each, band }; y += each + band; return l })
}
export interface Look { w: number; h: number; ratio: number; from: number; to: number; begin: number; end: number; lanes: Lane[]; waves: (Wave | null)[]; colors: string[]; items: Item[]; style: Style; css(name: string): string }

export function draw(c: CanvasRenderingContext2D, o: Look) {
  const { w, h, from, to } = o, x = (t: number) => (t - from) / (to - from) * w
  c.setTransform(o.ratio, 0, 0, o.ratio, 0, 0); c.fillStyle = o.css('--ink'); c.fillRect(0, 0, w, h)
  c.lineWidth = 1; c.strokeStyle = '#3B4258'; c.beginPath(); for (let i = 1; i < DIVS; i++) { const at = Math.round(w * i / DIVS) + .5; c.moveTo(at, 0); c.lineTo(at, h) } c.stroke()
  for (const l of o.lanes) {
    const wave = o.waves[l.line], up = l.top + l.band + l.h * .18, down = l.top + l.band + l.h * .86; if (!wave) continue
    const a = Math.max(0, x(Math.max(wave.from, o.begin))), b = Math.min(w, x(Math.min(wave.to, o.end))); if (b <= a) continue
    c.strokeStyle = c.fillStyle = o.colors[l.line]; c.lineWidth = 2; c.lineJoin = 'miter'; c.beginPath()
    let high = wave.start, last = a; c.moveTo(a, high ? up : down)
    for (let i = 0; i < wave.edges.length; i++) {
      const at = x(wave.edges[i]); high = !high
      // Many changes in one dot of the screen are one solid block
      if (at - last < .7 && i + 1 < wave.edges.length && x(wave.edges[i + 1]) - at < .7) { let k = i; while (k + 1 < wave.edges.length && x(wave.edges[k + 1]) - x(wave.edges[k]) < .7) { k++; high = !high } const end = x(wave.edges[k]); c.stroke(); c.globalAlpha = .55; c.fillRect(last, up, Math.max(1, end - last), down - up); c.globalAlpha = 1; c.beginPath(); c.moveTo(end, high ? up : down); last = end; i = k; continue }
      c.lineTo(at, high ? down : up); c.lineTo(at, high ? up : down); last = at
    }
    c.lineTo(b, high ? up : down); c.stroke()
    if (l.band) boxes(c, o, l.top + 2, x)
  }
}
function boxes(c: CanvasRenderingContext2D, o: Look, y: number, x: (t: number) => number) {
  c.font = `600 13px ${o.css('--mono') || 'monospace'}`; c.textAlign = 'center'; c.textBaseline = 'middle'; let end = -9
  for (const i of o.items) {
    const a = Math.max(-4, x(i.from)), b = Math.min(o.w + 4, x(i.to)), wide = b - a, h = BAND - 5
    if (i.kind === 'start' || i.kind === 'stop') { if (a < end + 1.5) continue; c.fillStyle = i.kind === 'start' ? '#5BE38F' : '#FF9C8C'; c.fillRect(a - 1, y, 2.5, h + 2); end = a; continue }
    if (b < end + 1) continue
    const s = i.kind === 'yes' ? '✓' : i.kind === 'no' ? '✗' : label(i, o.style)
    c.fillStyle = i.kind === 'address' ? o.css('--w-yellow') : i.kind === 'byte' ? o.css('--panel') : i.kind === 'no' ? '#FF9C8C' : '#9AA3BC'; c.fillRect(a + .5, y, Math.max(1, wide - 1), h); end = b
    const need = c.measureText(s).width; if (wide > need + 3) { c.fillStyle = o.css('--ink'); c.fillText(s, (a + b) / 2, y + h / 2 + .5) }
  }
}
