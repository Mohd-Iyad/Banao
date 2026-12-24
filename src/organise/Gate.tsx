// Banao Pro is one thing: planning a workshop and leading it live. Until it is released, a code from the developer opens it early.
import { useEffect, useRef, useState } from 'preact/hooks'
import { goHome } from '../app/place'
import { Pro } from './Pro'
import { enter, HOURS, LENGTH, tidy } from './access'

const SAY = { no: 'This code is not right. Check every letter, or ask for a new one.', over: 'This code has ended. Ask for a new one.', wait: 'Too many tries. Wait ten minutes and try again.', broken: 'This browser could not check the code. Update the browser, or try another one.' }
export function Gate() {
  const [code, setCode] = useState(''), [state, setState] = useState<'ask' | 'busy' | keyof typeof SAY>('ask'), input = useRef<HTMLInputElement>(null)
  useEffect(() => { input.current?.focus({ preventScroll: true }) }, [])
  const wrong = state !== 'ask' && state !== 'busy'
  const go = async (e: Event) => {
    e.preventDefault(); if (state === 'busy') return
    if (!tidy(code)) return input.current!.focus()
    setState('busy')
    let answer: 'yes' | keyof typeof SAY; try { answer = await enter(code) } catch (x) { console.error(x); answer = 'broken' }
    if (answer !== 'yes') { setState(answer); input.current?.select() }
  }
  return <main class="org gate">
    <div class="gate-top"><button type="button" class="btn" onClick={goHome}>Home page</button></div>
    <Pro>
      <form onSubmit={go}>
        <h3>Early access</h3><p>An organiser code opens Banao Pro now, before it is released.</p>
        <label class="org-field"><b>Your organiser code</b><input ref={input} class="gate-code" value={code} maxLength={LENGTH + 6} placeholder="ABCDE-23456" autocomplete="off" autocapitalize="characters" spellcheck={false}
          aria-invalid={wrong} aria-describedby="gate-say" onInput={e => { setCode(e.currentTarget.value.toUpperCase()); if (wrong) setState('ask') }} /></label>
        <button class="btn main" aria-disabled={state === 'busy'}>Open Banao Pro</button>
        <p id="gate-say" class={wrong ? 'gate-bad' : ''} role="status">{state === 'busy' ? 'Checking...' : wrong ? SAY[state] : `Banao Pro then stays open in this tab for ${HOURS} hours.`}</p></form>
    </Pro>
    <p class="gate-free">Learning stays free for everyone: all lessons and the workbench. Your students need no code and no account either.</p>
  </main>
}
