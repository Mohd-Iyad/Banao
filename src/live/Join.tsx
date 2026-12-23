import { useState } from 'preact/hooks'
import { why } from './ask'
import { help, join, leave, seat } from './student'
import './live.css'

/** Asks for a first name before the lessons of a live class */
export function Join() {
  const [name, setName] = useState(''), [no, setNo] = useState(''), [busy, setBusy] = useState(false)
  const go = async (e: Event) => { e.preventDefault(); const n = name.trim(); if (!n) return setNo(why('name')); setBusy(true); const error = await join(n); setBusy(false); setNo(error ? why(error) : '') }
  return <form class="join" onSubmit={go}><label for="join-name"><b>What is your first name?</b></label>
    <div><input id="join-name" ref={e => { if (e && !busy && !no) e.focus() }} value={name} maxLength={24} autocomplete="off" aria-invalid={!!no} aria-describedby="join-say" onInput={e => { setName(e.currentTarget.value); setNo('') }} />
      <button class="btn main" disabled={busy}>{busy ? 'Joining...' : 'Join the class'}</button></div>
    <p id="join-say" class={no ? 'bad' : ''} role={no ? 'alert' : undefined}>{no || 'Your teacher sees this name, the step you are on and your ticks. Do not type your full name.'}</p></form>
}
/** Above the lessons: which class this is, or why it stopped */
export function Seated() {
  const s = seat.value; if (!s) return null
  if (s.over) return <p class="seated over" role="status">{why(s.over)} <button type="button" class="link" onClick={leave}>Close</button></p>
  return s.me ? <p class="seated"><i aria-hidden="true" />You are in the class as <b>{s.name}</b></p> : null
}
/** In a lesson: puts a hand up */
export function Hand() {
  const s = seat.value; if (!s?.me || s.over) return null
  return <div class={`hand${help.value ? ' up' : ''}`}><p role="status">{help.value ? 'Your teacher can see that you need help.' : 'Stuck?'}</p>
    <button type="button" class="btn" onClick={() => { help.value = !help.value }}>{help.value ? 'I am fine now' : 'Ask your teacher'}</button></div>
}
