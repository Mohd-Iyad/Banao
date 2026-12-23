import { useEffect, useRef, useState } from 'preact/hooks'
import { goLessons } from '../app/place'
import { earned } from '../lessons/state'
import { Certificate, today } from './Certificate'

export function CertificatePage() {
  const e = earned.value, [name, setName] = useState(''), input = useRef<HTMLInputElement>(null)
  useEffect(() => { input.current?.focus() }, [])
  if (!e) return <div class="rb-none"><p>You get your certificate when all lessons have a tick.</p><button type="button" class="btn main" onClick={goLessons}>Go to the lessons</button></div>
  return <div class="sheet certpage">
    <div class="sheet-bar"><button type="button" class="btn" onClick={goLessons}>Back to the lessons</button></div>
    <form class="cert-ask" onSubmit={ev => { ev.preventDefault(); if (name.trim()) print(); else input.current!.focus() }}>
      <label><b>Type your name</b><input ref={input} value={name} maxLength={40} autocomplete="off" onInput={ev => setName(ev.currentTarget.value)} /></label>
      <button class="btn main">Print or save as PDF</button>
      <p>To keep it as a file, choose <b>Save as PDF</b> as the printer. Your name is not sent anywhere and Banao does not keep it.</p>
    </form>
    <Certificate name={name.trim()} title={e.title} lessons={e.lessons} date={today()} />
  </div>
}
