// All the parts, with a small picture of each. Click one, or drag it onto the circuit.
import { effect } from '@preact/signals'
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { project, run, view } from '../app/store'
import { PARTS } from '../parts'
import type { PartDef, PartGroup } from '../parts/def'
import type { Pt } from '../model/types'
import { cam, findPart, hand, mayEdit, outcome, pickUp, size, tell, toWorld } from './state'
import { findRoom } from './ops'
import { boxOf, inside } from './shape'
import './editor.css'

const ORDER: PartGroup[] = ['Boards', 'Basic parts', 'Lights', 'Inputs', 'Sensors', 'Sound and movement', 'Power', 'Switching', 'Chips']
const starting = (d: PartDef) => Object.fromEntries(d.props.map(p => [p.id, p.default]))
export const Picture = ({ def }: { def: PartDef }) => <svg viewBox={`0 0 ${def.size[0] * 10} ${def.size[1] * 10}`} aria-hidden="true" dangerouslySetInnerHTML={{ __html: def.draw(starting(def)) }} />

/** Best matches first: the name, then other words for it, then its group and what it does */
export function searchParts(defs: PartDef[], text: string): PartDef[] {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean); if (!words.length) return defs
  const score = (d: PartDef) => words.reduce((sum, w) => {
    const name = d.name.toLowerCase(), other = d.words.join(' ').toLowerCase()
    const s = name.startsWith(w) ? 4 : ` ${name}`.includes(` ${w}`) ? 3 : name.includes(w) ? 2.5 : ` ${other}`.includes(` ${w}`) ? 2 : other.includes(w) ? 1.5 : `${d.group} ${d.type}`.toLowerCase().includes(w) ? 1 : d.help.toLowerCase().includes(w) && w.length > 3 ? 0.5 : -99
    return sum + s
  }, 0)
  return defs.map((d, i) => ({ d, i, s: score(d) })).filter(x => x.s > 0).sort((a, b) => b.s - a.s || a.i - b.i).map(x => x.d)
}
/** Picks a part up for the arrow keys, over the nearest place where it fits */
function byKeys(def: PartDef) {
  const { w, h } = size.peek(), middle = toWorld(w / 2, h / 2).map(Math.round) as Pt
  const boards = project.peek().parts.filter(x => PARTS[x.type]?.pins[0]?.hole), at: Pt = def.mount !== 'base' && boards.length && !boards.some(b => inside(boxOf(project.peek(), PARTS, b), middle, -5)) ? middleOf(boards[0].id) ?? middle : middle
  if (!pickUp(def.type, at, { keys: true })) return
  const c = hand.peek(); if (c?.kind !== 'carry') return
  const by = findRoom(c.base, PARTS, c.ids, def.mount !== 'base' && boards.length > 0) ?? findRoom(c.base, PARTS, c.ids, false); if (by) hand.value = { ...c, by }
  document.querySelector<HTMLElement>('.ed')?.focus({ preventScroll: true }); if (outcome.peek()?.blocked) tell(outcome.peek()!.blocked!)
}
const middleOf = (id: string): Pt | null => { const p = project.peek().parts.find(x => x.id === id), d = p && PARTS[p.type]; return d ? [(p.at?.[0] ?? 0) + d.size[0] / 2, (p.at?.[1] ?? 0) + d.size[1] / 2] : null }

export function PartsDrawer({ only }: { /** show just these types */ only?: string[] }) {
  const [text, setText] = useState(''), box = useRef<HTMLInputElement>(null)
  const all = Object.values(PARTS).filter(d => !only || only.includes(d.type)), found = searchParts(all, text), groups = ORDER.map(g => ({ g, list: all.filter(d => d.group === g) })).filter(x => x.list.length)
  useLayoutEffect(() => effect(() => { if (findPart.value) { box.current?.focus(); box.current?.select(); findPart.value = 0 } }), [])
  const start = (e: PointerEvent, d: PartDef) => {
    if (e.button !== 0 || !mayEdit(e.currentTarget as Element)) return
    view.value = '2d' // parts are placed on the wiring
    const x = e.clientX, y = e.clientY, id = e.pointerId, el = document.querySelector('.ed')
    const go = (held: boolean, v: PointerEvent) => { const r = el?.getBoundingClientRect(); if (r) pickUp(d.type, toWorld(v.clientX - r.left, v.clientY - r.top), { held }) }
    const move = (v: PointerEvent) => { if (v.pointerId === id && Math.hypot(v.clientX - x, v.clientY - y) > 4) { off(); go(true, v) } }, up = (v: PointerEvent) => { off(); if (v.type === 'pointerup') go(false, v) }
    const off = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up) }
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up)
  }
  const tile = (d: PartDef) => <button type="button" key={d.type} data-type={d.type} title={d.help} aria-label={`Add ${d.name}. ${d.help}`} onPointerDown={e => start(e, d)} onDragStart={e => e.preventDefault()} onClick={e => { if (e.detail === 0 && mayEdit(e.currentTarget)) byKeys(d) }}><Picture def={d} /><span>{d.name}</span></button>
  return <div class="ed-drawer" data-guide="parts">
    <input ref={box} type="search" class="ed-search" placeholder="Search parts" aria-label="Search parts" value={text} onInput={e => setText(e.currentTarget.value)} onKeyDown={e => { if (e.key === 'Escape') { setText(''); document.querySelector<HTMLElement>('.ed')?.focus() } else if (e.key === 'Enter' && text && found[0] && mayEdit(e.currentTarget)) { byKeys(found[0]); setText('') } }} />
    {text.trim() ? found.length ? <div class="ed-tiles">{found.map(tile)}</div> : <p class="ed-none">No part is called "{text.trim()}". Try "light", "sound" or "turn".</p>
      : groups.map(({ g, list }) => <section key={g}><h3>{g}</h3><div class="ed-tiles">{list.map(tile)}</div></section>)}
    <Ghost />
  </div>
}
/** The part under the pointer until it reaches the circuit */
function Ghost() {
  const h = hand.value, el = useRef<HTMLDivElement>(null), out = h?.kind === 'carry' && h.outside && run.value === 'stopped', part = out ? h.base.parts.find(x => x.id === h.ids[0]) : undefined, def = part && PARTS[part.type]
  useEffect(() => { if (!out) return; const f = (e: PointerEvent) => { if (el.current) { el.current.style.transform = `translate(${e.clientX}px,${e.clientY}px) translate(-50%,-50%)`; el.current.style.visibility = 'visible' } }; addEventListener('pointermove', f); return () => removeEventListener('pointermove', f) }, [out])
  const k = cam.value.k; return def ? <div class="ed-ghost" ref={el} style={{ width: `${def.size[0] * k}px` }}><Picture def={def} /></div> : null
}
