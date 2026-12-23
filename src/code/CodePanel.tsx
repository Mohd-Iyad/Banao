import { signal } from '@preact/signals'
import { useRef } from 'preact/hooks'
import { nudge } from '../app/bridge'
import { making } from '../app/making'
import './code.css'
import { CodeBox } from './CodeBox'
import { SerialArea, type Volts } from './SerialArea'

const USUAL = 57
/** How much of the height the code gets, in percent. The smallest sizes are in code.css. */
const share = signal(USUAL)
const set = (n: number) => { share.value = Math.round(Math.max(20, Math.min(90, n))); requestAnimationFrame(nudge) }

export interface CodePanelProps { volts?: Volts; /** The lesson's own code. Shows "Reset code" when the student's code is different. */ resetTo?: string | null }

export default function CodePanel({ volts, resetTo }: CodePanelProps) {
  const panel = useRef<HTMLDivElement>(null)
  const drag = (e: PointerEvent) => {
    const bar = e.currentTarget as HTMLElement; if (!bar.hasPointerCapture(e.pointerId)) return
    const all = panel.current!.getBoundingClientRect(), head = 40, usable = all.height - head - bar.offsetHeight
    set((e.clientY - bar.offsetHeight / 2 - all.top - head) / usable * 100)
  }
  const keys = (e: KeyboardEvent) => {
    const to = { ArrowUp: share.value - 4, ArrowDown: share.value + 4, PageUp: share.value - 12, PageDown: share.value + 12, Home: 20, End: 90, Enter: USUAL }[e.key]
    if (to !== undefined) { e.preventDefault(); set(to) }
  }
  const reading = making.value && !making.value.wrong && (making.value.stage === 'check' || making.value.stage === 'build')
  return <div class={`code-panel${reading ? ' reading' : ''}`} ref={panel} style={{ gridTemplateRows: `40px minmax(var(--code-least), ${share.value}fr) 9px minmax(var(--serial-least), ${100 - share.value}fr)` }}>
    <CodeBox resetTo={resetTo} />
    <div class="code-divider" role="separator" tabIndex={0} aria-orientation="horizontal" aria-label="Height of the code box" aria-valuenow={share.value} aria-valuemin={20} aria-valuemax={90}
      title="Drag to make the code box bigger or smaller" onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId) }} onPointerMove={drag} onDblClick={() => set(USUAL)} onKeyDown={keys}><span /></div>
    <SerialArea volts={volts} />
  </div>
}
