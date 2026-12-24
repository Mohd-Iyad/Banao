import { useLayoutEffect, useRef } from 'preact/hooks'
import { PARTS } from '../parts'

/** A small drawing of a part, scaled to fit */
export function PartPic({ type }: { type: string }) {
  const def = Object.hasOwn(PARTS, type) ? PARTS[type] : undefined, svg = useRef<SVGSVGElement>(null)
  const props = Object.fromEntries((def?.props ?? []).map(p => [p.id, p.default])), span = def?.mount === 'stretch' ? Math.hypot(def.pins[1].at[0] - def.pins[0].at[0], def.pins[1].at[1] - def.pins[0].at[1]) : undefined
  useLayoutEffect(() => {
    const s = svg.current; if (!def || !s) return
    if (span === undefined) return s.setAttribute('viewBox', `-4 -4 ${def.size[0] * 10 + 8} ${def.size[1] * 10 + 8}`)
    const b = s.getBBox(); if (b.width) s.setAttribute('viewBox', `${b.x - 4} ${b.y - 4} ${b.width + 8} ${b.height + 8}`)
  }, [type])
  return def ? <svg ref={svg} aria-hidden="true" dangerouslySetInnerHTML={{ __html: def.draw(props, span) }} /> : null
}
