import { useRef } from 'preact/hooks'
import { nudge } from './bridge'
import { keepSizes, LEAST, type Panel, ROOM, setSize, sized, sizes } from './sizes'

const box = (sel: string) => document.querySelector(sel)?.getBoundingClientRect()
/** The edge of a panel, which can be dragged. Nothing is drawn: the cursor changes and the line turns blue. `at`: the side of the panel it sits on. `panel`: a selector. It changes a size and never moves a panel away from its place. */
export function Sizer({ name, at, panel, what }: { name: Panel; at: 'left' | 'right' | 'top'; panel: string; what: string }) {
  const from = useRef<{ p: number; size: number; spare: number } | null>(null), up = at === 'top'
  const start = (p: number) => {
    const b = box(panel), all = box(name === 'sensors' ? '.bay' : '.stage'); if (!b || !all) return null
    return { p, size: up ? b.height : b.width, spare: up ? all.height - ROOM.y : all.width - (name === 'sensors' ? b.width : 0) - ROOM.x }
  }
  const frame = useRef(0), later = (p: number) => { cancelAnimationFrame(frame.current); frame.current = requestAnimationFrame(() => { if (from.current) go(from.current, p) }) }
  const go = (s: NonNullable<typeof from.current>, p: number) => { setSize(name, sized(name, s.size, (p - s.p) * (at === 'right' ? 1 : -1), s.spare)); requestAnimationFrame(nudge) }
  const place = (e: PointerEvent) => up ? e.clientY : e.clientX
  const end = () => { if (from.current) { from.current = null; keepSizes() } }
  const reset = () => { setSize(name); keepSizes(); requestAnimationFrame(nudge) }
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'Enter') { e.preventDefault(); return reset() }
    const by = { [up ? 'ArrowUp' : 'ArrowLeft']: -1, [up ? 'ArrowDown' : 'ArrowRight']: 1 }[e.key], s = by && start(0); if (!by || !s) return
    e.preventDefault(); go(s, by * (e.shiftKey ? 80 : 20)); keepSizes()
  }
  return <div class={`sizer on-${at} for-${name}`} role="separator" tabIndex={0} aria-orientation={up ? 'horizontal' : 'vertical'} aria-label={`Size of ${what}`} aria-valuenow={sizes.value[name] ?? LEAST[name]} aria-valuemin={LEAST[name]}
    title={`Drag to make ${what} bigger or smaller. Click twice for the usual size.`}
    onPointerDown={e => { if (e.button) return; from.current = start(place(e)); if (from.current) e.currentTarget.setPointerCapture(e.pointerId) }} onPointerMove={e => { if (from.current) later(place(e)) }}
    onPointerUp={e => { if (from.current) { cancelAnimationFrame(frame.current); go(from.current, place(e)) } end() }} onLostPointerCapture={end} onDblClick={reset} onKeyDown={keys} />
}
