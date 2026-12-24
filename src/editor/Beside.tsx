// Everything that floats beside the drawing: names, the bar for the selection, sliders, faults, and the From / To boxes.
import { effect, signal } from '@preact/signals'
import type { ComponentChildren } from 'preact'
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { lit, tip } from '../app/bridge'
import { edit, project, run, selected, shownFaults } from '../app/store'
import type { Fault } from '../sim/protocol'
import { type Part, type Pt, type Ref, partOf } from '../model/types'
import { probing, stopPicking, TIPS } from '../instruments/probe'
import { PARTS } from '../parts'
import { calm } from '../parts/live'
import { Dialog } from '../save/Dialog'
import { type ControlDef, type PropDef, range, ranged, turnOf } from '../parts/def'
import { actions, type Action, chosenParts, chosenProps, chosenWires, propText } from './actions'
import { COLORS } from './colors'
import { dotsOn, pressCurrent, showAnyway } from './current'
import { addWire, onlyOne, setColor, setProp, taken } from './ops'
import { along } from './route'
import { Stick } from './Stick'
import { around, type Box, boxOf, defOf, joinBoxes, pointOf } from './shape'
import { cam, cancel, commit, controlValue, fit, glide, hand, hasClip, hover, lost, marked, mayEdit, menu, outcome, pasteAt, popover, readOnly, replacePart, routes, setControl, shown, size, tell, toWorld, typing, zoomAt } from './state'
import { findPin, lower, openPin, partName, pinName, readValue, samplePin, showValue, suggest } from './words'

const dot = (at: Pt | null): Box | null => at && { x0: at[0], y0: at[1], x1: at[0], y1: at[1] }

/** While the circuit runs, the names stay in the corner beside the view switch, so that nothing covers what is happening */
const Name = ({ children, late, ...more }: { children: ComponentChildren; late?: boolean; side: 'above' | 'below'; gap?: number; box: () => Box | null }) =>
  run.value === 'stopped' ? <Stick cls={`ed-tag${late ? ' late' : ''}`} {...more}>{children}</Stick> : <div class="ed-float ed-tag ed-corner">{children}</div>
/** Name and purpose of what is under the pointer */
export function Tag() {
  const h = hover.value, held = hand.value, p = project.value, named = marked.value
  if (menu.value || tip.value || held && held.kind !== 'wire') return null
  const r = held?.kind === 'wire' ? held.over : h?.kind === 'pin' ? h.ref : named.at(-1)
  if (r) {
    const [id, pin] = [r.slice(0, r.indexOf(':')), r.slice(r.indexOf(':') + 1)], q = defOf(PARTS, partOf(p, id))?.pins.find(x => x.id === pin); if (!q) return null
    const used = held?.kind === 'wire' && r !== held.from && taken(p, x => x === held.move?.id).has(r) && onlyOne(p, PARTS, r)
    return <Name side="above" box={() => dot(pointOf(p, PARTS, r))}><b>{q.hole ? q.name : pinName(p, PARTS, r)}</b><span>{used ? 'Already used. Pick a free one.' : q.help}</span></Name>
  }
  if (h?.kind === 'wire') { const w = p.wires.find(x => x.id === h.id), way = w && routes.value.get(w.id); return w && way ? <Name late side="above" box={() => dot(along(way.pts).at)}><b>{pinName(p, PARTS, w.from)} to {pinName(p, PARTS, w.to)}</b></Name> : null }
  if (h?.kind === 'part' && !selected.value.includes(h.id)) {
    const part = partOf(p, h.id), def = defOf(PARTS, part); if (!part || def?.mount === 'base') return null
    return <Name late side="below" gap={6} box={() => boxOf(p, PARTS, part)}><b>{partName(p, PARTS, h.id)}{def?.props[0]?.kind === 'number' ? `, ${propText(def.props[0], part)}` : ''}</b></Name>
  }
  return null
}
/** Why the thing in the hand does not fit here */
export function Blocked() {
  const o = outcome.value, h = hand.value; if (tip.value) return null
  if (!o?.blocked || !h || h.kind === 'carry' && h.outside) return null
  const box = h.kind === 'carry' ? () => joinBoxes(o.project.parts.filter(x => h.ids.includes(x.id)).map(x => boxOf(o.project, PARTS, x))) : () => dot((h as { to: Pt }).to)
  return <Stick cls="ed-tag ed-stop" side="below" box={box}><b>{o.blocked}</b></Stick>
}

const setAll = (parts: Part[], d: PropDef, v: string | number) => edit(p => parts.reduce((q, x) => setProp(q, x.id, d.id, v), p), `prop.${d.id}`)
function Value({ parts, d }: { parts: Part[]; d: PropDef }) {
  const now = parts[0].props?.[d.id] ?? d.default, [text, setText] = useState(''), [wrong, setWrong] = useState('')
  const put = (v: string | number) => { setAll(parts, d, v); setWrong(''); tell(`${d.name} ${d.kind === 'number' ? showValue(v as number, d.unit) : d.choices.find(c => c.value === v)?.name}`) }
  if (d.kind === 'choice') return <fieldset><legend>{d.name}</legend><div class="ed-choices">{d.choices.map(c => <button type="button" key={c.value} class="ed-btn" aria-pressed={c.value === now} onClick={() => put(c.value)}>{COLORS.some(x => x.id === c.value) && <i class="ed-swatch" style={{ background: `var(--w-${c.value})` }} />}{c.name}</button>)}</div></fieldset>
  const own = (e: Event) => { e.preventDefault(); const v = readValue(text, d.unit); if (v === null) setWrong(`Type a number, like ${showValue(d.default, d.unit)}`); else if (v < d.min || v > d.max) setWrong(`Use ${showValue(d.min, d.unit)} to ${showValue(d.max, d.unit)}`); else { put(v); setText('') } }
  return <fieldset><legend>{d.name}</legend><div class="ed-choices">{(d.choices ?? []).map(v => <button type="button" key={v} class="ed-btn" aria-pressed={v === now} onClick={() => put(v)}>{showValue(v, d.unit)}</button>)}</div>
    <form class="ed-own" onSubmit={own}><label>Another value <input value={text} onInput={e => setText(e.currentTarget.value)} placeholder={showValue(Number(now), d.unit)} size={9} /></label><button class="ed-btn">Use it</button></form>{wrong && <p class="ed-wrong" role="alert">{wrong}</p>}</fieldset>
}
function Popover() {
  const what = popover.value, parts = chosenParts(), wires = chosenWires(), el = useRef<HTMLDivElement>(null)
  useEffect(() => { if (what && what !== 'help') (el.current?.querySelector<HTMLElement>('[aria-pressed=true]') ?? el.current?.querySelector<HTMLElement>('button,input'))?.focus({ preventScroll: true }) }, [what])
  // Above the bar if it fits, so that the part stays in view and the bar stays where it is
  useLayoutEffect(() => effect(() => {
    cam.value; const h = size.value.h, e = el.current, bar = e?.parentElement; if (!e || !bar) return
    const m = new DOMMatrix(bar.style.transform), top = m.f, x = Math.min(0, size.value.w - 8 - e.offsetWidth - m.e), tall = e.offsetHeight, y = top - tall - 6 >= 8 ? -tall - 6 : top + bar.offsetHeight + 6 + tall <= h - 8 ? bar.offsetHeight + 6 : Math.max(8, h - 8 - tall) - top
    e.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`
  }))
  if (!what) return null
  const def = parts[0] && defOf(PARTS, parts[0])
  return <div class="ed-pop" ref={el}>
    {what === 'value' && chosenProps(parts).map(d => <Value key={d.id} parts={parts} d={d} />)}
    {what === 'color' && wires.length > 0 && <fieldset><legend>Wire colour</legend><div class="ed-colors">{COLORS.map(c => <button type="button" key={c.id} class="ed-btn" aria-pressed={c.id === wires[0].color} onClick={() => { edit(p => setColor(p, wires.map(w => w.id), c.id)); tell(`${c.name} wire`) }}><i class="ed-swatch" style={{ background: `var(--w-${c.id})` }} />{c.name}</button>)}</div></fieldset>}
    {what === 'help' && def && <div class="ed-help"><b>{def.name}</b><p>{def.help}</p>{def.pins.length <= 8 && <ul>{def.pins.map(q => <li key={q.id}><b>{q.name}</b> {q.help}</li>)}</ul>}</div>}
  </div>
}
/** The box round everything that is selected */
const chosenBox = () => {
  const p = shown.value, ids = selected.value, b = joinBoxes(p.parts.filter(x => ids.includes(x.id)).map(x => boxOf(p, PARTS, x))), w = around(p.wires.filter(x => ids.includes(x.id)).flatMap(x => { const r = routes.value.get(x.id); return r ? [along(r.pts).at] : [] }))
  return b && w ? joinBoxes([b, w]) : b ?? w
}
export const barFocus = signal(0)
export function Bar() {
  const ids = selected.value, el = useRef<HTMLSpanElement>(null), jump = barFocus.value
  useEffect(() => { if (jump) { el.current?.querySelector('button')?.focus({ preventScroll: true }); barFocus.value = 0 } }, [jump])
  if (!ids.length || hand.value || menu.value) return null
  // While the circuit runs, a chosen sensor is worked from its card in the side panel. Nothing can be rotated or deleted then, so the bar would only be in the way.
  if (run.value !== 'stopped' && ids.length === 1 && defOf(PARTS, partOf(project.value, ids[0]))?.controls.length) return null
  const all = actions(); if (!all.length) return null
  return <Stick rank={1} cls="ed-bar" side="above" box={chosenBox} role="toolbar" aria-label="Selection">
    <span class="ed-row" ref={el}>{all.map(a => <button type="button" key={a.id} class="ed-btn" data-act={a.id} title={a.label + (a.keys ? ` (${a.keys})` : '')} aria-label={a.id === 'value' ? `${a.label}: ${a.short}` : a.label} aria-expanded={['value', 'color', 'help'].includes(a.id) ? popover.value === a.id : undefined} onClick={e => a.do(e.currentTarget)}>{a.icon}{a.id !== 'help' && <span>{a.short}</span>}</button>)}</span>
    <Popover />
  </Stick>
}
export function Menu({ all }: { all: () => void }) {
  const at = menu.value, el = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => { const e = el.current; if (!e || !at) return; const s = size.peek(); e.style.transform = `translate(${Math.max(8, Math.min(at.x, s.w - e.offsetWidth - 8))}px,${Math.max(8, Math.min(at.y, s.h - e.offsetHeight - 8))}px)`; e.querySelector('button')?.focus({ preventScroll: true }) }, [at])
  if (!at) return null
  const spot = () => { const r = el.current!.parentElement!.getBoundingClientRect(); return { x: r.left + at.x, y: r.top + at.y } }, can = !readOnly.value
  const items: Pick<Action, 'id' | 'label' | 'keys' | 'icon' | 'do'>[] = selected.value.length ? actions() : [
    ...(can && hasClip() ? [{ id: 'paste', label: 'Paste', keys: 'Ctrl+V', icon: null, do: () => { if (mayEdit(spot())) pasteAt(toWorld(at.x, at.y)) } }] : []),
    { id: 'all', label: 'Select everything', keys: 'Ctrl+A', icon: null, do: all }, { id: 'fit', label: 'Fit the circuit on the screen', keys: 'F', icon: null, do: fit }]
  const keys = (e: KeyboardEvent) => { const b = [...el.current!.querySelectorAll('button')], i = b.indexOf(document.activeElement as HTMLButtonElement), to = e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowUp' ? i - 1 : NaN; if (!Number.isNaN(to)) { e.preventDefault(); b[(to + b.length) % b.length].focus() } }
  return <div class="ed-float ed-menu" role="menu" ref={el} onKeyDown={keys}>{items.map(a => <button type="button" role="menuitem" key={a.id} onClick={() => { menu.value = null; a.do(spot()) }}>{a.icon ?? <i />}<span>{a.label}</span><kbd>{a.keys}</kbd></button>)}</div>
}

/** Sliders and switches beside the one chosen part. While the circuit runs they are in the side panel, so that nothing covers the circuit. */
export function panels(): { part: Part; list: ControlDef[] }[] {
  const ids = selected.value; if (ids.length !== 1 || run.value !== 'stopped') return []
  return project.value.parts.flatMap(part => {
    const def = defOf(PARTS, part); if (!def?.controls.length) return []
    const list = ids[0] === part.id ? def.controls.filter(c => c.kind !== 'press') : []
    return list.length ? [{ part, list }] : []
  })
}
export function Panels() {
  if (hand.value && hand.value.kind !== 'wire') return null
  return <>{panels().map(({ part, list }) => <Stick rank={0} key={part.id} cls="ed-panel" side="above" gap={8} avoid={() => shown.value.parts.filter(x => x.id !== part.id && defOf(PARTS, x)?.mount !== 'base').map(x => boxOf(shown.value, PARTS, x))} box={() => boxOf(shown.value, PARTS, partOf(shown.value, part.id) ?? part)} role="group" aria-label={`${partName(project.value, PARTS, part.id)} controls`}>{list.map(c => <Control key={c.id} part={part} c={c} />)}</Stick>)}</>
}
function Control({ part, c }: { part: Part; c: ControlDef }) {
  const v = controlValue(part.id, c)
  if (c.kind === 'switch') return <button type="button" class="ed-btn ed-toggle" role="switch" aria-checked={!!v} aria-label={c.name} onClick={() => setControl(part.id, c, !v)}><i /><span>{v ? c.on : c.off}</span></button>
  if (c.kind !== 'slider') return null
  const n = v as number, text = c.names ? c.names[n] : c.id === 'cm' && n === 0 ? c.low : c.unit ? `${+n.toFixed(2)} ${c.unit}` : `${Math.round((n - c.min) / (c.max - c.min) * 100)}%`
  return <label class="ed-slide"><span><b>{c.name}</b><output>{text}</output></span><input type="range" {...range(c, n)} aria-valuetext={text} style={{ '--at': `${turnOf(c, n) * 100}%` }} onInput={e => setControl(part.id, c, ranged(c, +e.currentTarget.value))} /><span class="ed-ends"><span>{c.low}</span><span>{c.high}</span></span></label>
}

const BadMark = () => <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M8 1.6L15 14H1z" fill="currentColor" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" /><path d="M8 6v4M8 12v.1" stroke="var(--mark)" stroke-width="1.8" stroke-linecap="round" /></svg>
/** Faults beside the part or pin they are about. `why` false: only what a person can see, not the cause. */
export function Faults({ why }: { why: boolean }) {
  const [open, setOpen] = useState<string | null>(null), [near, setNear] = useState<string | null>(null), p = project.value, groups = new Map<string, Fault[]>()
  for (const f of shownFaults.value) { const k = f.at.part ?? (f.at.ref ? f.at.ref.slice(0, f.at.ref.indexOf(':')) + (partOf(p, f.at.ref.slice(0, f.at.ref.indexOf(':')))?.leads ? '' : f.at.ref) : f.at.wire ?? ''); groups.set(k, [...groups.get(k) ?? [], f]) }
  if (hand.value && hand.value.kind !== 'wire') return null
  return <>{[...groups].map(([key, all]) => {
    all.sort((a, b) => +(b.level === 'part') - +(a.level === 'part')); const f = all[0], shownNow = open === key, burned = all.find(x => x.kind === 'burned' && x.at.part)
    const small = f.level !== 'part' && !shownNow && near !== key // a warning is only a mark until someone looks at it
    const come = () => setNear(key), go = () => setNear(null)
    const box = (): Box | null => { const q = shown.value, part = f.at.part && partOf(q, f.at.part); if (part) return boxOf(q, PARTS, part); if (f.at.ref) return dot(pointOf(q, PARTS, f.at.ref)); const r = f.at.wire && routes.value.get(f.at.wire); return r ? dot(along(r.pts).at) : null }
    // A part with its legs on the upper side: a mark above it would lie on the wires that somebody has to move
    const wiresAbove = () => { const q = shown.value, part = f.at.part && partOf(q, f.at.part); if (!part) return false; const b = boxOf(q, PARTS, part), ys = PARTS[part.type].pins.map(x => pointOf(q, PARTS, `${part.id}:${x.id}`)).flatMap(x => x ? [x[1]] : []); return !!b && ys.length > 0 && ys.reduce((a, y) => a + y, 0) / ys.length < (b.y0 + b.y1) / 2 - 1 }
    return <Stick rank={2} key={key} cls={`ed-fault ${f.level === 'part' ? 'bad' : 'warn'}${shownNow || near === key ? ' open' : ''}`} onPointerEnter={come} onPointerLeave={go} onFocusIn={come} onFocusOut={go} side={wiresAbove() ? 'below' : 'above'} gap={6} box={box}>
      <div class="ed-row"><button type="button" class="ed-sym" aria-label={f.symptom} aria-expanded={shownNow} onClick={() => setOpen(shownNow ? null : key)}><BadMark />{!small && <span>{f.symptom}</span>}{all.length > 1 && !shownNow && !small && <em>+{all.length - 1}</em>}</button>
        {burned && !readOnly.value && <button type="button" class="ed-btn ed-swap" onClick={() => { setOpen(null); replacePart(burned.at.part!) }}>Replace part</button>}</div>
      {shownNow && <div class="ed-why">{all.map((x, i) => <div key={x.id}>{i > 0 && <b>{x.symptom}</b>}{why ? <p>{x.explain}</p> : i === 0 && <p>Look closely at this part and the wires around it. What do you notice?</p>}</div>)}</div>}
    </Stick>
  })}</>
}

const SHAKE = [0, -4, 4, -3, 3, -1, 0].map(x => ({ transform: `translateX(${x}px)` }))
/** The moving dots on the wires. In a very big circuit the box shakes its head first, and asks. */
function CurrentSwitch() {
  const box = useRef<HTMLButtonElement>(null), [asks, setAsks] = useState(false), close = () => setAsks(false), own = (e: Event) => e.stopPropagation()
  const press = () => { if (pressCurrent()) return; if (!calm()) box.current!.animate(SHAKE, { duration: 300, easing: 'ease-out' }); setAsks(true) }
  return <><button ref={box} type="button" class="ed-btn ed-flow" role="switch" aria-checked={dotsOn.value} onClick={press}><i /><span>Show current</span></button>
    {asks && <div class="ed-asks" onPointerDown={own} onKeyDown={own} onContextMenu={own} onDblClick={own}><Dialog title="This circuit is very big" close={close}>
      <p class="save-lead">It has {project.value.wires.length} wires. Showing the current on all of them needs a lot of your computer's power, and can make Banao slow.</p>
      <p>The circuit works the same with the current hidden.</p>
      <div class="save-row ed-anyway"><button type="button" class="save-btn main" autofocus onClick={close}>Cancel (recommended)</button><button type="button" class="save-btn" onClick={() => { showAnyway(); close() }}>Show current anyway</button></div>
    </Dialog></div>}</>
}
export function Zoom() {
  return <div class="ed-zoom">{project.value.wires.length > 0 && <CurrentSwitch />}
    <button type="button" class="ed-btn sq" aria-label="Zoom out" title="Zoom out" onClick={() => glide(() => zoomAt(1 / 1.25))}>&minus;</button><button type="button" class="ed-btn sq" aria-label="Zoom in" title="Zoom in" onClick={() => glide(() => zoomAt(1.25))}>+</button><button type="button" class="ed-btn" title="Fit the circuit on the screen (F)" onClick={() => glide(fit)}>Fit</button>
    {lost.value && !hand.value && <button type="button" class="ed-btn main ed-lost" onClick={() => glide(fit)}>Show my circuit</button>}</div>
}
/** What to do with the thing in the hand, and a way out that can be clicked */
export function Hint() {
  const h = hand.value, want = h ? null : probing.value?.want; let text = want ? `Click the pin or hole for ${want[0] === 'l' ? '' : 'the '}${TIPS[want].name.replace(/^./, c => want === 'a' || want === 'b' ? c : c.toLowerCase())}.` : ''
  if (h?.kind === 'wire' && !h.held) text = h.move ? 'Click the pin or hole where this end should go.' : 'Click the pin or hole where the wire should end. Click an empty place to bend it.'
  else if (h?.kind === 'carry' && !h.held) { const one = h.ids.length === 1 ? lower(partName(h.base, PARTS, h.ids[0]).replace(/ \d+$/, '')) : 'parts'; text = h.keys ? 'Arrow keys move it. Enter drops it.' : `Click where the ${one} should go.` }
  return text ? <div class="ed-hint">{lit.value.length ? null : <span>{text}</span>}<button type="button" class="ed-btn" onClick={() => { cancel(); stopPicking() }}>Cancel <kbd>Esc</kbd></button></div> : null
}
export function Empty({ children }: { children?: ComponentChildren }) {
  return project.value.parts.length || hand.value && hand.value.kind === 'carry' && !hand.value.outside ? null : <div class="ed-empty"><div><p>Drag a board here</p>{children && <div class="ed-ui">{children}</div>}</div></div>
}

function PinBox({ label, text, set, wrong, id, first }: { label: string; text: string; set: (s: string) => void; wrong: string; id: string; first?: boolean }) {
  const [open, setOpen] = useState(false), [i, setI] = useState(-1), found = open ? suggest(project.value, PARTS, text) : [], el = useRef<HTMLInputElement>(null)
  useLayoutEffect(() => { if (first) el.current?.focus({ preventScroll: true }) }, [])
  const take = (s: string) => { set(s); setOpen(false); setI(-1) }
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setOpen(true); if (found.length) setI((i + (e.key === 'ArrowDown' ? 1 : i < 0 ? 0 : -1) + found.length) % found.length) }
    else if (e.key === 'Enter' && open && i >= 0 && found[i]) { e.preventDefault(); take(found[i].label) }
    else if (e.key === 'Escape' && open && found.length) { e.stopPropagation(); setOpen(false) }
  }
  return <div class="ed-pin"><label for={id}>{label}</label><input id={id} ref={el} value={text} autocomplete="off" spellcheck={false} role="combobox" aria-expanded={open && found.length > 0} aria-controls={`${id}-list`} aria-activedescendant={i >= 0 ? `${id}-${i}` : undefined} aria-invalid={!!wrong} aria-describedby={wrong ? `${id}-wrong` : undefined}
    onInput={e => { set(e.currentTarget.value); setOpen(true); setI(-1) }} onKeyDown={keys} onBlur={() => setOpen(false)} />
    {found.length > 0 && <ul role="listbox" id={`${id}-list`} aria-label={`${label} suggestions`}>{found.map((x, k) => <li key={x.ref} id={`${id}-${k}`} role="option" aria-selected={k === i} onMouseDown={e => { e.preventDefault(); take(x.label) }}><b>{x.label}</b><span>{x.name}</span></li>)}</ul>}
    {wrong && <p class="ed-wrong" id={`${id}-wrong`} role="alert">{wrong}</p>}</div>
}
/** Adds a wire by typing both ends */
export function FromTo({ done }: { done: () => void }) {
  const [from, setFrom] = useState(''), [to, setTo] = useState(''), [wrong, setWrong] = useState<[string, string]>(['', '']), [added, setAdded] = useState(''), [n, setN] = useState(0)
  const see = (t: string): Ref | null => { const f = t.trim() ? findPin(project.peek(), PARTS, t) : null; return f?.ok ? f.ref : null }
  useEffect(() => { marked.value = [see(from), see(to)].filter(x => x !== null) }, [from, to]); useEffect(() => () => { marked.value = [] }, [])
  const add = (e: Event) => {
    e.preventDefault(); const p = project.peek(), open = (t: string) => { const f = findPin(p, PARTS, t); return f.ok ? openPin(p, PARTS, f.ref) : f }, a = open(from), b = open(to)
    if (!a.ok || !b.ok) return setWrong([a.ok ? '' : a.why, b.ok ? '' : b.why])
    const r = addWire(p, PARTS, a.ref, b.ref)
    if (!r.ok) { const fromUsed = taken(p).has(a.ref) && onlyOne(p, PARTS, a.ref); return setWrong(fromUsed ? [r.why, ''] : ['', r.why]) }
    commit(r.project); const text = `Wire from ${pinName(p, PARTS, a.ref)} to ${pinName(p, PARTS, b.ref)}`; tell(text); setAdded(text); setWrong(['', '']); setFrom(''); setTo(''); setN(n + 1)
  }
  return <form class="ed-float ed-fromto" aria-label="Add a wire" onSubmit={add} onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); typing.value = false; done() } }}>
    <PinBox key={`f${n}`} id="ed-from" label="From" text={from} set={setFrom} wrong={wrong[0]} first /><PinBox key={`t${n}`} id="ed-to" label="To" text={to} set={setTo} wrong={wrong[1]} />
    <button class="ed-btn main">Add wire</button><button type="button" class="ed-btn" onClick={() => { typing.value = false; done() }}>Close</button>
    <p class="ed-note">{added ? `Added: ${added}` : `Type a pin, like "${samplePin(project.value)}" or "a10"`}</p></form>
}
