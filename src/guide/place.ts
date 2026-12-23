// Where the label and the Guide Wire go. Pure: boxes in, positions out, all in page pixels.
export interface Box { x: number; y: number; w: number; h: number }
export type Side = 'below' | 'above' | 'left' | 'right'
/** `arrow` is how far along the label's edge its little arrow sits */
export interface Placed { x: number; y: number; side: Side; arrow: number }

const GAP = 11, EDGE = 8, TIP = 16
/** Shared area of two boxes */
export const cross = (a: Box, b: Box) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(Math.max(lo, hi), v))

/** A ring is drawn 4 px wide on both sides of its line, so it keeps 5 px from the edge of the screen */
export function keepWhole(b: Box, screen: Box): Box {
  const x = Math.max(b.x, screen.x + 5), y = Math.max(b.y, screen.y + 5)
  return { x, y, w: Math.min(b.x + b.w, screen.x + screen.w - 5) - x, h: Math.min(b.y + b.h, screen.y + screen.h - 5) - y }
}

/** The first side with a free place; if there is none, the one that covers least. It never covers the target if any side has room. */
export function placeLabel(ring: Box, size: { w: number; h: number }, screen: Box, avoid: Box[], sides: Side[]): Placed {
  const cx = ring.x + ring.w / 2, cy = ring.y + ring.h / 2, all: Side[] = [...sides, ...(['below', 'above', 'left', 'right'] as const).filter(s => !sides.includes(s))]
  let best: Placed | null = null, least = Infinity
  all.forEach((side, i) => {
    const tall = side === 'left' || side === 'right', room = (tall ? size.h : size.w) / 2 - TIP
    for (const slide of [0, -room, room]) {
      const x = clamp(tall ? side === 'left' ? ring.x - GAP - size.w : ring.x + ring.w + GAP : cx - size.w / 2 + slide, screen.x + EDGE, screen.x + screen.w - EDGE - size.w)
      const y = clamp(tall ? cy - size.h / 2 + slide : side === 'above' ? ring.y - GAP - size.h : ring.y + ring.h + GAP, screen.y + EDGE, screen.y + screen.h - EDGE - size.h)
      const b = { x, y, ...size }, cost = cross(b, ring) * 1000 + avoid.reduce((n, a) => n + cross(b, a), 0) * 10 + i * 4 + (slide ? 1 : 0) + (sides.includes(side) ? 0 : 20)
      if (cost < least) { least = cost; best = { x, y, side, arrow: tall ? clamp(cy - y, 12, size.h - 12) : clamp(cx - x, 12, size.w - 12) } }
    }
  })
  return best!
}

export function wrap(text: string, max: number, width: (s: string) => number): string[] {
  const lines: string[] = []; let line = ''
  for (const word of text.split(' ')) { const t = line ? `${line} ${word}` : word; if (line && width(t) > max) { lines.push(line); line = word } else line = t }
  return [...lines, line]
}

/** From the step's plug, down beside the text, under it and out of the panel. Null if the text is scrolled out of sight. */
export function panelRoute(plug: Box, step: Box, panel: Box): { d: string; out: { x: number; y: number } } | null {
  const x = plug.x + plug.w / 2, top = plug.y + plug.h - 2, y = step.y + step.h - 7, edge = panel.x + panel.w - 1
  if (top < panel.y || y > panel.y + panel.h - 4 || y - top < 16) return null
  return { d: `M${x} ${top}V${y - 14}Q${x} ${y} ${x + 14} ${y}H${edge}`, out: { x: edge, y } }
}
/** From the panel's edge to the target, or to its label when that is in the way. `lane` is a free height above the circuit. */
export function dottedRoute(from: { x: number; y: number }, ring: Box, label: Placed & { w: number; h: number }, lane: number): string {
  const x = from.x + 8, y = from.y, ry = ring.y + ring.h / 2
  if (label.side === 'left') {
    const ly = label.y + label.h / 2
    if (label.y > lane + 30) { const tx = label.x + label.w - 24; return `M${x} ${y}C${x + 53} ${y} ${x + 3} ${lane} ${x + 73} ${lane}H${tx - 14}Q${tx} ${lane} ${tx} ${lane + 14}V${label.y - 7}` }
    return `M${x} ${y}C${x + 53} ${y} ${x + 3} ${lane} ${x + 73} ${lane}H${Math.max(x + 74, label.x - 50)}C${label.x - 20} ${lane} ${label.x - 30} ${ly} ${label.x - 6} ${ly}`
  }
  const end = ring.x - 5, bend = Math.min(110, Math.max(30, (end - x) / 2))
  return `M${x} ${y}C${x + Math.min(73, bend)} ${y} ${end - bend} ${ry + 17} ${end} ${ry + 3}`
}
