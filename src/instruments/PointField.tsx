import { isBread } from '../parts/boards'
import { useState } from 'preact/hooks'
import { nets, project } from '../app/store'
import { findPin, samplePin } from '../editor/words'
import { type Ref, ref } from '../model/types'
import { PARTS } from '../parts'
import { partPins } from './circuit'
import { said, typed } from './names'
import { pick, probing, stopPicking, type Tip, TIPS } from './probe'

/** A point on the circuit: click Pick and then a pin, or type its name */
export function PointField({ want, value, set, short, hint }: { want: Tip; value: Ref | null; set(r: Ref): void; short?: boolean; /** What to suggest while the box is empty */ hint?: string }) {
  const [text, setText] = useState<string | null>(null), [bad, setBad] = useState(''), on = probing.value?.want === want, t = TIPS[want], id = `pt-${want}`, sample = samplePin(project.value)
  const there = value && nets.value.of(value) >= 0 ? value : null
  const use = () => {
    if (text === null) return; if (!text.trim()) { setText(null); setBad(''); return }
    const f = findPin(project.value, PARTS, text); if (f.ok) { set(f.ref); if (on) stopPicking(); setText(null); setBad('') } else setBad(f.why)
  }
  const options = text === null ? [] : project.value.parts.filter(p => !isBread(p.type) && PARTS[p.type]).flatMap(p => PARTS[p.type].pins.map(q => ref(p.id, q.id))).filter(r => partPins(project.value, nets.value, r).length > 1)
  return <div class="in-point">
    <label for={id}><i class={`in-tip ${want}`} style={want[0] === 'l' ? { background: t.color, color: 'var(--ink)' } : undefined} aria-hidden="true">{want === 'ground' ? <svg viewBox="0 0 14 14"><path d="M7 1v5M1.5 6h11M4 9h6M6 12h2" /></svg> : t.label}</i>{!short && <span>{t.name}</span>}{short && <span class="sr">{t.name}</span>}</label>
    <input id={id} class={bad ? 'bad' : ''} list={`${id}-list`} autocomplete="off" spellcheck={false} placeholder={hint ?? (short ? want[0] === 'l' ? sample : `like ${sample}` : `${sample} or a10`)} title={there ? said(there) : `Type a pin or a hole, like ${sample} or a10`} value={text ?? (there ? typed(there) : '')} aria-invalid={!!bad} aria-describedby={bad ? `${id}-bad` : undefined}
      onFocus={e => { setText(e.currentTarget.value); e.currentTarget.select() }} onInput={e => { setText(e.currentTarget.value); setBad('') }} onBlur={use} onKeyDown={e => { if (e.key === 'Enter') use(); if (e.key === 'Escape') { setText(null); setBad('') } }} />
    <datalist id={`${id}-list`}>{options.map(r => <option key={r} value={typed(r)}>{said(r)}</option>)}</datalist>
    <button type="button" class={`btn small${on ? ' in-on' : ''}`} aria-pressed={on} title="Then click a pin or a hole on the circuit" aria-label={`Pick ${t.name.toLowerCase()} on the circuit`} onClick={() => pick(want, r => { set(r); setText(null); setBad('') })}>{on ? 'Click a pin' : 'Pick'}</button>
    {bad && <p id={`${id}-bad`} class="in-bad" role="alert">{bad}</p>}
  </div>
}
