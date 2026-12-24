import { useEffect, useRef, useState } from 'preact/hooks'
import { why } from './ask'
import { backToClass, help, inClass, join, leave, quit, seat } from './student'
import './live.css'

/** Asks for a first name before the lessons of a live class */
export function Join() {
  const [name, setName] = useState(''), [no, setNo] = useState(''), [busy, setBusy] = useState(false)
  const go = async (e: Event) => { e.preventDefault(); const n = name.trim(); if (!n) return setNo(why('name')); setBusy(true); const error = await join(n); setBusy(false); setNo(error ? why(error) : '') }
  return <form class="join" onSubmit={go}><label for="join-name"><b>What is your first name?</b></label>
    <div><input id="join-name" ref={e => { if (e && !busy && !no) e.focus() }} value={name} maxLength={24} autocomplete="off" aria-invalid={!!no} aria-describedby="join-say" onInput={e => { setName(e.currentTarget.value); setNo('') }} />
      <button class="btn main" disabled={busy}>{busy ? 'Joining...' : 'Join the class'}</button></div>
    <p id="join-say" class={no ? 'bad' : ''} role={no ? 'alert' : undefined}>{no || 'Your teacher sees this name, the step you are on and your ticks. Do not type your full name.'}</p>
    <button type="button" class="link" onClick={quit}>This is not my class</button></form>
}
/** Above the lessons: which class this is, or why it stopped */
export function Seated() {
  const s = inClass.value; if (!s) return null
  if (s.over) return <p class="seated ended" role="status">{why(s.over)} <button type="button" class="link" onClick={leave}>Close</button></p>
  return s.me ? <div class="seated"><p><i aria-hidden="true" />You are in the class as <b>{s.name}</b></p><Leave what="the class" code={s.id} /></div> : null
}
/** Out of a class or a workshop. It asks once, because the lessons on the page change. */
export function Leave({ what, code }: { what: string; code?: string }) {
  const [sure, setSure] = useState(false), no = useRef<HTMLButtonElement>(null)
  useEffect(() => { if (sure) no.current?.focus() }, [sure])
  if (!sure) return <button type="button" class="btn small" onClick={() => setSure(true)}>Leave {what}</button>
  return <div class="leaving" role="group" aria-label={`Leave ${what}?`}><p><b>Leave {what}?</b> Your ticks stay. {code ? <>To come back, choose Join a class and type <b class="klass-code">{code}</b>.</> : 'To come back, open the link again.'}</p>
    <button type="button" class="btn small" onClick={quit}>Yes, leave</button><button type="button" class="btn small main" ref={no} onClick={() => setSure(false)}>Stay</button></div>
}
/** On the lessons for everybody, for somebody who is still in a class */
export function Aside() {
  const s = seat.value; if (!s?.aside) return null
  return <div class="seated"><p><i aria-hidden="true" />You are still in the class <b>{s.aside.title || 'of your teacher'}</b> as <b>{s.name}</b></p><button type="button" class="btn small main" onClick={backToClass}>Go to my class</button></div>
}
/** In a lesson: puts a hand up */
export function Hand() {
  const s = inClass.value; if (!s?.me || s.over) return null
  return <div class={`hand${help.value ? ' up' : ''}`}><p role="status">{help.value ? 'Your teacher can see that you need help.' : 'Stuck?'}</p>
    <button type="button" class="btn" onClick={() => { help.value = !help.value }}>{help.value ? 'I am fine now' : 'Ask your teacher'}</button></div>
}
