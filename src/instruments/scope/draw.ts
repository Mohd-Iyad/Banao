import type { ScopeTrace } from '../../sim/protocol'
import { DIVS, ROWS } from './wave'

export const LINE = [{ color: '--w-yellow', dash: [] as number[] }, { color: '--w-blue', dash: [7, 4] }]
/** `y`: volts to 0 (top) .. 1 (bottom) */
export interface Look { w: number; h: number; ratio: number; show: [boolean, boolean]; y(volts: number, ch: number): number; css(name: string): string }

export function draw(c: CanvasRenderingContext2D, t: ScopeTrace | null, o: Look) {
  const { w, h } = o; c.setTransform(o.ratio, 0, 0, o.ratio, 0, 0); c.fillStyle = o.css('--ink'); c.fillRect(0, 0, w, h)
  c.lineWidth = 1; c.setLineDash([]); c.strokeStyle = '#3B4258'; c.beginPath()
  for (let i = 1; i < DIVS; i++) { const x = Math.round(w * i / DIVS) + .5; c.moveTo(x, 0); c.lineTo(x, h) }
  for (let i = 1; i < ROWS; i++) { const y = Math.round(h * i / ROWS) + .5; c.moveTo(0, y); c.lineTo(w, y) }
  c.stroke(); c.strokeStyle = '#6A7390'; c.beginPath(); const m = Math.round(h / 2) + .5; c.moveTo(0, m); c.lineTo(w, m); c.stroke()
  if (!t) return
  c.lineJoin = 'round'; c.lineCap = 'butt'; c.lineWidth = 2.2
  for (const ch of [1, 0]) {
    if (!o.show[ch]) continue
    const lo = t.lo[ch], hi = t.hi[ch], clip = (y: number) => Math.min(h + 9, Math.max(-9, y * h)); let pen = false, last = 0
    c.strokeStyle = o.css(LINE[ch].color); c.setLineDash(LINE[ch].dash); c.beginPath()
    for (let i = 0; i < t.n; i++) {
      if (!Number.isFinite(lo[i])) { pen = false; continue }
      const x = (i + .5) / t.n * w, a = clip(o.y(hi[i], ch)), b = clip(o.y(lo[i], ch))
      if (!pen) { c.moveTo(x, a); pen = true; last = a; if (b - a > .7) { c.lineTo(x, b); last = b } continue }
      // The nearer end first, so a slope stays one line and a spike is still drawn whole
      const [near, far] = Math.abs(a - last) <= Math.abs(b - last) ? [a, b] : [b, a]
      c.lineTo(x, near); last = near; if (b - a > .7) { c.lineTo(x, far); last = far }
    }
    c.stroke()
  }
  c.setLineDash([])
}
