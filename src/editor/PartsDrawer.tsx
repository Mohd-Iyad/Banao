// All the parts, with a small picture of each. Click one, or drag it onto the circuit.
import { effect, signal } from '@preact/signals'
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { mode, project, run, view } from '../app/store'
import { PARTS } from '../parts'
import { DIGITAL_GROUPS, isDigital, type PartDef, type PartGroup } from '../parts/def'
import type { Pt } from '../model/types'
import { cam, findPart, hand, mayEdit, outcome, pickUp, size, tell, toWorld } from './state'
import { LabSwitch } from './DigitalLab'
import { labOn, labWanted } from './lab'
import { findRoom } from './ops'
import { boxOf, inside } from './shape'
import './editor.css'

const ORDER: PartGroup[] = ['Boards', 'Basic parts', 'Lights', 'Inputs', 'Sensors', 'Sound and movement', 'Power', 'Switching', 'Chips']
/** Short names for the buttons that jump to a group */
const SHORT: Partial<Record<PartGroup, string>> = { 'Basic parts': 'Basic', 'Sound and movement': 'Movement', 'Digital inputs': 'Inputs', 'Display drivers': 'Displays' }
/** The last kinds that were picked up in this tab, newest first */
const lately = signal<string[]>([]), LATELY = 4
const note = (type: string) => { lately.value = [type, ...lately.peek().filter(t => t !== type)].slice(0, LATELY) }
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
  note(def.type)
  const c = hand.peek(); if (c?.kind !== 'carry') return
  const by = findRoom(c.base, PARTS, c.ids, def.mount !== 'base' && boards.length > 0) ?? findRoom(c.base, PARTS, c.ids, false); if (by) hand.value = { ...c, by }
  document.querySelector<HTMLElement>('.ed')?.focus({ preventScroll: true }); if (outcome.peek()?.blocked) tell(outcome.peek()!.blocked!)
}
const middleOf = (id: string): Pt | null => { const p = project.peek().parts.find(x => x.id === id), d = p && PARTS[p.type]; return d ? [(p.at?.[0] ?? 0) + d.size[0] / 2, (p.at?.[1] ?? 0) + d.size[1] / 2] : null }

export function PartsDrawer({ only }: { /** show just these types */ only?: string[] }) {
  const [text, setText] = useState(''), box = useRef<HTMLInputElement>(null)
  const bench = !only && mode.value === 'advanced', on = bench && labOn.value, every = Object.values(PARTS).filter(d => !only || only.includes(d.type)), all = bench && !on ? every.filter(d => !isDigital(d)) : every
  const found = searchParts(all, text), more = bench && !on && text.trim() ? searchParts(every.filter(isDigital), text).length : 0
  const sets = (names: readonly PartGroup[]) => names.map(g => ({ g, list: all.filter(d => d.group === g) })).filter(x => x.list.length), groups = sets(ORDER), digital = sets(DIGITAL_GROUPS)
  const recent = bench ? lately.value.map(t => PARTS[t]).filter(d => d && (on || !isDigital(d))) : []
  useLayoutEffect(() => effect(() => { if (findPart.value) { box.current?.focus(); box.current?.select(); findPart.value = 0 } }), [])
  const start = (e: PointerEvent, d: PartDef) => {
    if (e.button !== 0 || !mayEdit(e.currentTarget as Element)) return
    view.value = '2d' // parts are placed on the wiring
    const x = e.clientX, y = e.clientY, id = e.pointerId, el = document.querySelector('.ed')
    const go = (held: boolean, v: PointerEvent) => { const r = el?.getBoundingClientRect(); if (r && pickUp(d.type, toWorld(v.clientX - r.left, v.clientY - r.top), { held })) note(d.type) }
    const move = (v: PointerEvent) => { if (v.pointerId === id && Math.hypot(v.clientX - x, v.clientY - y) > 4) { off(); go(true, v) } }, up = (v: PointerEvent) => { off(); if (v.type === 'pointerup') go(false, v) }
    const off = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up) }
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up)
  }
  const tile = (d: PartDef) => <button type="button" key={d.type} data-type={d.type} title={d.help} aria-label={`Add ${d.name}. ${d.help}`} onPointerDown={e => start(e, d)} onDragStart={e => e.preventDefault()} onClick={e => { if (e.detail === 0 && mayEdit(e.currentTarget)) byKeys(d) }}><Picture def={d} /><span>{d.name}</span></button>
  const section = ({ g, list }: { g: PartGroup; list: PartDef[] }) => <section key={g} data-group={g}><h3 tabIndex={-1}>{g}</h3><div class="ed-tiles">{list.map(tile)}</div></section>
  return <div class="ed-drawer" data-guide="parts">
    <input ref={box} type="search" class="ed-search" placeholder="Search parts" aria-label="Search parts" value={text} onInput={e => setText(e.currentTarget.value)} onKeyDown={e => { if (e.key === 'Escape') { setText(''); document.querySelector<HTMLElement>('.ed')?.focus() } else if (e.key === 'Enter' && text && found[0] && mayEdit(e.currentTarget)) { byKeys(found[0]); setText('') } }} />
    {bench && <LabSwitch />}
    {text.trim() ? <>{found.length ? <div class="ed-tiles">{found.map(tile)}</div> : !more && <p class="ed-none">No part is called "{text.trim()}". Try "light", "sound" or "turn".</p>}
      {more > 0 && <p class="ed-none">{found.length ? `${more} more in the Digital lab.` : `${more === 1 ? '1 part' : `${more} parts`} in the Digital lab.`} <button type="button" class="link" onClick={() => { labWanted.value = true; box.current?.focus() }}>Turn it on</button></p>}</>
      : <>
        {digital.length > 0 && <Jump to={[...digital.map(x => x.g), groups[0].g]} last="Other parts" />}
        {digital.map(section)}
        {digital.length > 0 && <h3 class="ed-more">Other parts</h3>}
        {bench && <Jump to={groups.map(x => x.g)} />}
        {recent.length > 0 && <section><h3>Used lately</h3><div class="ed-tiles">{recent.map(tile)}</div></section>}
        {groups.map(section)}
      </>}
    <Ghost />
  </div>
}
/** One small button for each group: it brings the group to the top of the list */
function Jump({ to, last }: { to: PartGroup[]; /** What the last button is called */ last?: string }) {
  const go = (e: Event, g: PartGroup) => { const h = (e.currentTarget as Element).closest('.ed-drawer')?.querySelector<HTMLElement>(`[data-group="${g}"] h3`); h?.scrollIntoView({ block: 'start' }); h?.focus({ preventScroll: true }) }
  return <nav class="ed-jump" aria-label={last ? 'Digital parts' : 'Kinds of parts'}>{to.map((g, i) => <button type="button" key={g} onClick={e => go(e, g)}>{last && i === to.length - 1 ? last : SHORT[g] ?? g}</button>)}</nav>
}
/** The part under the pointer until it reaches the circuit */
function Ghost() {
  const h = hand.value, el = useRef<HTMLDivElement>(null), out = h?.kind === 'carry' && h.outside && run.value === 'stopped', part = out ? h.base.parts.find(x => x.id === h.ids[0]) : undefined, def = part && PARTS[part.type]
  useEffect(() => { if (!out) return; const f = (e: PointerEvent) => { if (el.current) { el.current.style.transform = `translate(${e.clientX}px,${e.clientY}px) translate(-50%,-50%)`; el.current.style.visibility = 'visible' } }; addEventListener('pointermove', f); return () => removeEventListener('pointermove', f) }, [out])
  const k = cam.value.k; return def ? <div class="ed-ghost" ref={el} style={{ width: `${def.size[0] * k}px` }}><Picture def={def} /></div> : null
}
