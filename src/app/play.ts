// The parts on the table of the home page really work: press the yellow button and all of them get power for a moment
import { PARTS } from '../parts'
import type { PartState } from '../parts/def'
import { OLED_AT } from '../parts/displays'
import { calm } from '../parts/live'

const FACE = ['..XXXXXX..', '.X......X.', 'X..X..X..X', 'X..X..X..X', 'X........X', 'X.X....X.X', '.X.XXXX.X.', '..XXXXXX..']
const DOT = 6.6, FACE_AT = [OLED_AT[0] + 64 - DOT * 4.5, OLED_AT[1] + 32 - DOT * 3.5]
const face = FACE.flatMap((row, y) => [...row].flatMap((c, x) => c === 'X' ? [`M${(FACE_AT[0] + x * DOT).toFixed(1)} ${(FACE_AT[1] + y * DOT).toFixed(1)}h.01`] : [])).join('')
const wave = (t: number, shift: number) => Math.max(0, Math.sin(t * 2.2 + shift))
/** What a part does after `t` seconds, with 0 to 1 of its power */
function working(type: string, t: number, p: number): PartState {
  const still = calm()
  switch (type) {
    case 'led': return { bright: p * (still || t % .8 < .5 || p < 1 ? 1 : .04) }
    case 'rgbled': return { r: p * wave(t, 1.6), g: p * wave(t, 3.7), b: p * wave(t, 5.8) }
    case 'motor': return { rpm: still ? 0 : 400 * p, angle: t * 900 * p }
    case 'servo': return { angle: still ? 90 : 90 + 60 * p * Math.sin(t * 2.6) }
    case 'buzzer': return { hz: 440, loud: p * (still || t % .8 < .3 ? 1 : 0) }
    case 'uno': case 'esp32': case 'esp32s3': case 'esp32c3': return { on: p, L: p * (still || t % .8 < .5 ? 1 : 0) }
    default: return {}
  }
}
/** Shows a part working in its drawing. No power: it rests. */
export function run(svg: Element | null | undefined, type: string, t: number, power: number) {
  const def = PARTS[type], g = svg as SVGGElement | null; if (!g || !def) return
  if (type === 'oled') { const d = g.querySelector('.p-dots'); if (d) { d.setAttribute('d', power > .5 ? face : ''); d.setAttribute('stroke-width', '5.6') } return }
  def.live?.(g, { ...Object.fromEntries(def.stateKeys.map(k => [k, 0])), ...(type === 'servo' ? { angle: 90 } : null), ...(power ? working(type, t, power) : null) }, Object.fromEntries(def.props.map(d => [d.id, d.default])))
}

/** Power for one part, or for the whole table. Draws only while something works. */
export function table(root: HTMLElement) {
  const ends = new Map<string, number>(), began = new Map<string, number>(); let raf = 0
  const toys = () => [...root.querySelectorAll<HTMLElement>('.toy')]
  const tick = (now: number) => {
    raf = 0; let busy = false
    for (const e of toys()) {
      const type = e.dataset.type!, end = ends.get(type) ?? 0; if (!end) continue
      const t = (now - began.get(type)!) / 1000, left = (end - now) / 1000, p = Math.max(0, Math.min(1, t * 6, left * 4))
      run(e.querySelector('svg'), type, Math.max(0, t), left > 0 ? p : 0); if (left > 0) busy = true; else ends.delete(type)
    }
    root.classList.toggle('on', (ends.get('*') ?? 0) > now)
    if (busy) raf = requestAnimationFrame(tick)
  }
  /** `seconds` below zero: this long from now, also when more was given before */
  const give = (type: string, seconds: number) => { const now = performance.now(); for (const k of type === '*' ? ['*', ...toys().map(e => e.dataset.type!)] : [type]) { if ((ends.get(k) ?? 0) < now) began.set(k, now); ends.set(k, seconds < 0 ? now - seconds * 1000 : Math.max(ends.get(k) ?? 0, now + seconds * 1000)) } if (!raf) raf = requestAnimationFrame(tick) }
  return { give, stop: () => cancelAnimationFrame(raf) }
}
