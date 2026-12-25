import type { ComponentType } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { Sizer } from '../app/Sizer'
import { nudge } from '../app/bridge'
import { code, instrumentsOpen, mode, shutPages } from '../app/store'
import { labOn } from '../editor/lab'
import './instruments.css'
import { Inputs } from './Inputs'
import { startMeter } from './meter'
import { Meter } from './MeterTab'
import { HIDDEN, summary } from './problems'
import { Problems } from './ProblemsTab'
import { watchPicking } from './probe'
import { startSteady } from './steady'
import { sendsMessages, servesPages, tab, talksToPhone, type Tab, tall } from './tabs'

const got = new Map<string, ComponentType>()
/** The big instruments are only downloaded when somebody opens them */
function Later({ name, load }: { name: string; load(): Promise<ComponentType> }) {
  const [, again] = useState(0), [bad, setBad] = useState(false), View = got.get(name)
  const go = () => { setBad(false); load().then(v => { got.set(name, v); again(n => n + 1) }, () => setBad(true)) }
  useEffect(() => { if (!View) go() }, [name])
  if (View) return <View />
  return bad ? <div class="in-empty" role="alert"><p>The {name.toLowerCase()} could not be downloaded. Check the internet connection.</p><button type="button" class="btn small" onClick={go}>Try again</button></div> : <p class="in-empty">Getting the {name.toLowerCase()} ready...</p>
}
const Supply = () => <Later name="Power supply" load={() => import('./Supply').then(m => m.Supply)} />
const Generator = () => <Later name="Signal generator" load={() => import('./Generator').then(m => m.Generator)} />
const Words = () => <Later name="Word generator" load={() => import('./WordGen').then(m => m.WordGen)} />
const Logic = () => <Later name="Logic analyser" load={() => import('./logic/Logic').then(m => m.Logic)} />
const Scope = () => <Later name="Oscilloscope" load={() => import('./scope/Scope').then(m => m.Scope)} />
const Web = () => <Later name="Web page" load={() => import('./WebPage').then(m => m.WebPage)} />
const Mail = () => <Later name="Message server" load={() => import('./Messages').then(m => m.Messages)} />
const Shut = () => <Later name="Blocked page" load={() => import('./ShutPage').then(m => m.ShutPage)} />
const Handy = () => <Later name="Phone" load={() => import('./Phone').then(m => m.Phone)} />
const Drawing = () => <Later name="Schematic" load={() => import('./Schematic').then(m => m.Schematic)} />

interface Props { advanced?: boolean; /** In a lesson's Fix and Challenge steps: say what is wrong, but not why */ hideCauses?: boolean }
/** The bottom bar. Its tray opens below the circuit and never covers it. */
export default function InstrumentsBar({ advanced = mode.value === 'advanced', hideCauses = false }: Props) {
  const open = instrumentsOpen.value, tabs: [Tab, string][] = [['meter', 'Meter'], ['inputs', 'Inputs'], ...(advanced ? [['supply', 'Power supply'], ['generator', 'Signal generator'], ['scope', 'Oscilloscope'], ['logic', 'Logic analyser'], ['schematic', 'Schematic'], ...(labOn.value ? [['words', 'Word generator']] : [])] as [Tab, string][] : []), ...(sendsMessages(code.value) ? [['messages', 'Messages']] as [Tab, string][] : []), ...(Object.keys(shutPages.value).length ? [['shut', 'Blocked page']] as [Tab, string][] : []), ...(talksToPhone(code.value) ? [['phone', 'Phone']] as [Tab, string][] : []), ...(servesPages(code.value) ? [['web', 'Web page']] as [Tab, string][] : [])]
  const now = tab.value === 'problems' || tabs.some(([t]) => t === tab.value) ? tab.value : 'meter', big = now in tall.value, high = !!tall.value[now], last = useRef<Tab>('meter'), row = useRef<HTMLDivElement>(null), n = summary.value
  useEffect(() => { const stops = [startSteady(), startMeter(), watchPicking()]; return () => stops.forEach(f => f()) }, [])
  useEffect(() => { if (now !== tab.peek()) tab.value = now; if (now !== 'problems') last.current = now }, [now])
  useEffect(nudge, [open, now, tall.value])
  const keys = (e: KeyboardEvent) => {
    const i = Math.max(0, tabs.findIndex(([t]) => t === now)), to = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : null; if (to === null) return
    e.preventDefault(); const k = (to + tabs.length) % tabs.length; tab.value = tabs[k][0]; (row.current?.children[k] as HTMLElement).focus()
  }
  return <div class="in-bar">
    {open && <Sizer name="tray" at="top" panel="#in-tray" what="the instruments" />}
    <div class="footrow">
      <button type="button" class="btn small" data-guide="instruments" aria-expanded={open} onClick={() => { if (!open && now === 'problems') tab.value = last.current; instrumentsOpen.value = !open }}>Instruments</button>
      <button type="button" id="in-tab-problems" class={`btn small${n === 'No problems' || n === HIDDEN ? '' : ' has'}${open && now === 'problems' ? ' in-shown' : ''}`} data-guide="problems" aria-expanded={open && now === 'problems'} onClick={() => { const shut = open && now === 'problems'; tab.value = shut ? last.current : 'problems'; instrumentsOpen.value = !shut }}>{n}</button>
      <span class="sr" role="status">{n}</span>
      {open && <><div class="in-tabs" role="tablist" aria-label="Instruments" ref={row} onKeyDown={keys}>{tabs.map(([t, name]) => <button type="button" key={t} role="tab" id={`in-tab-${t}`} aria-selected={t === now} aria-controls="in-tray" tabIndex={t === now || now === 'problems' && t === last.current ? 0 : -1} onClick={() => { tab.value = t }}>{name}</button>)}</div>
        {big && <button type="button" class="btn small in-size" onClick={() => { tall.value = { ...tall.value, [now]: !high } }}>{high ? 'Smaller' : 'Bigger'}</button>}</>}
    </div>
    {open && <div class={`in-tray${high ? ' tall' : ''}`} id="in-tray" role={now === 'problems' ? 'region' : 'tabpanel'} aria-labelledby={`in-tab-${now}`}>
      {now === 'meter' ? <Meter /> : now === 'inputs' ? <Inputs /> : now === 'problems' ? <Problems hideCauses={hideCauses} /> : now === 'supply' ? <Supply /> : now === 'generator' ? <Generator /> : now === 'words' ? <Words /> : now === 'logic' ? <Logic /> : now === 'web' ? <Web /> : now === 'phone' ? <Handy /> : now === 'messages' ? <Mail /> : now === 'shut' ? <Shut /> : now === 'scope' ? <Scope /> : <Drawing />}
    </div>}
  </div>
}
