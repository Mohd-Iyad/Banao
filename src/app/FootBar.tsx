import { useEffect, useRef, useState } from 'preact/hooks'
import { step } from '../lessons/controller'
import { pointed } from '../lessons/state'
import type { Point } from '../lessons/types'
import { say } from './bridge'
import { lineText } from './lineText'
import { Piece } from './pieces'
import { faults, instrumentsOpen, problems, screen, selected, view } from './store'

interface Item { key: string; kind: 'code' | 'wiring'; title: string; help: string; point: Point | null; select?: string }

function items(): Item[] {
  const st = screen.value === 'lesson' ? step.value?.kind : null, secret = st === 'fix' || st === 'challenge'
  return [...problems.value.map((p, i): Item => { const line = lineText(p.line); return { key: `c${i}`, kind: 'code', title: p.title, help: p.help, point: line ? { at: { line }, say: 'Look at this line' } : null } }),
    ...faults.value.map((f): Item => ({ key: f.id, kind: 'wiring', title: f.symptom, help: secret ? '' : f.explain, select: f.at.part ?? f.at.wire,
      point: f.at.ref ? { at: { ref: f.at.ref }, say: 'Here' } : f.at.part ? { at: { part: f.at.part }, say: 'Here' } : f.at.wire ? { at: { wire: f.at.wire }, say: 'This wire' } : null }))]
}

export function FootBar() {
  const list = items(), [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null), codeBad = problems.value.length, wires = faults.value.length
  const name = [codeBad && `${codeBad} code problem${codeBad > 1 ? 's' : ''}`, wires && `${wires} wiring problem${wires > 1 ? 's' : ''}`].filter(Boolean).join(', ') || 'No problems'
  useEffect(() => {
    if (!open) return
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); button.current?.focus() } }, away = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    addEventListener('keydown', key); addEventListener('pointerdown', away); return () => { removeEventListener('keydown', key); removeEventListener('pointerdown', away) }
  }, [open])
  const go = (i: Item) => { setOpen(false); if (i.point && !('line' in i.point.at)) view.value = '2d'; if (i.select) selected.value = [i.select]; pointed.value = i.point }
  const secret = step.value?.kind === 'fix' && !list.length
  return <footer class="foot">
    <div class="footrow">
      <button type="button" class="btn small" data-guide="instruments" aria-expanded={instrumentsOpen.value} onClick={() => { instrumentsOpen.value = !instrumentsOpen.value }}>Instruments</button>
      <div class="problems" ref={box}>
        <button type="button" ref={button} class={`btn small${list.length ? ' has' : ''}`} data-guide="problems" aria-expanded={list.length ? open : undefined}
          onClick={e => { if (list.length) setOpen(!open); else say(secret ? 'Something is not right. A hint can help.' : 'Everything looks fine', e.currentTarget) }}>{name}</button>
        {open && list.length > 0 && <ul class="problist" aria-label="Problems">{list.map(i => <li key={i.key}><button type="button" onClick={() => go(i)}><small>{i.kind === 'code' ? 'Code' : 'Wiring'}</small><b>{i.title}</b>{i.help && <span>{i.help}</span>}{i.point && <em>Show me</em>}</button></li>)}</ul>}
      </div>
    </div>
    {instrumentsOpen.value && <div class="tray"><Piece from="../instruments/InstrumentsBar.tsx" name="InstrumentsBar" what="The instruments" /></div>}
  </footer>
}
