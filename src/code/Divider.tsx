import type { Signal } from '@preact/signals'
import { nudge } from '../app/bridge'

const LEAST = 20, MOST = 90
/** The bar between two boxes that stand above each other. `share`: how much of the height the upper one gets, in percent. The row of the grid above both is `head` pixels high. */
export function Divider({ share, usual, head, what }: { share: Signal<number>; usual: number; head: number; what: string }) {
  const set = (n: number) => { share.value = Math.round(Math.max(LEAST, Math.min(MOST, n))); requestAnimationFrame(nudge) }
  const drag = (e: PointerEvent) => {
    const bar = e.currentTarget as HTMLElement; if (!bar.hasPointerCapture(e.pointerId)) return
    const all = bar.parentElement!.getBoundingClientRect(), usable = all.height - head - bar.offsetHeight
    set((e.clientY - bar.offsetHeight / 2 - all.top - head) / usable * 100)
  }
  const keys = (e: KeyboardEvent) => {
    const to = { ArrowUp: share.value - 4, ArrowDown: share.value + 4, PageUp: share.value - 12, PageDown: share.value + 12, Home: LEAST, End: MOST, Enter: usual }[e.key]
    if (to !== undefined) { e.preventDefault(); set(to) }
  }
  return <div class="code-divider" role="separator" tabIndex={0} aria-orientation="horizontal" aria-label={`Height of the ${what}`} aria-valuenow={share.value} aria-valuemin={LEAST} aria-valuemax={MOST}
    title={`Drag to make the ${what} bigger or smaller`} onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId) }} onPointerMove={drag} onDblClick={() => set(usual)} onKeyDown={keys}><span /></div>
}
