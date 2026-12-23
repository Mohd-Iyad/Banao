import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { type Placed, placeLabel } from '../guide/place'
import { tip } from './bridge'

/** A short message beside the thing that was clicked. Esc or a click anywhere else closes it. */
export function Tip() {
  const t = tip.value, box = useRef<HTMLDivElement>(null), [at, setAt] = useState<Placed | null>(null)
  useLayoutEffect(() => {
    if (!t || !box.current) return setAt(null)
    setAt(placeLabel({ x: t.x - 6, y: t.y - 2, w: 12, h: 4 }, { w: box.current.offsetWidth, h: box.current.offsetHeight }, { x: 0, y: 0, w: innerWidth, h: innerHeight }, [], ['above', 'below']))
  }, [t])
  useEffect(() => {
    if (!t) return
    const close = () => { if (tip.peek() === t) tip.value = null }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }, away = (e: Event) => { if (!box.current?.contains(e.target as Node)) close() }
    addEventListener('keydown', key, true); addEventListener('resize', close)
    const later = setTimeout(() => addEventListener('pointerdown', away, true)) // not the click that opened it
    return () => { clearTimeout(later); removeEventListener('keydown', key, true); removeEventListener('resize', close); removeEventListener('pointerdown', away, true) }
  }, [t])
  return <div class="tiphost" role="status">{t && <div ref={box} class={`tip ${at?.side ?? ''}`} style={at ? { left: `${at.x}px`, top: `${at.y}px`, '--at': `${at.arrow}px` } : { visibility: 'hidden' }}>
    <span>{t.text}</span>{t.action && <button type="button" onClick={() => { const go = t.action!.do; tip.value = null; go() }}>{t.action.label}</button>}
  </div>}</div>
}
