// The way in to the organiser page: a code, or later a subscription
import { useEffect, useRef, useState } from 'preact/hooks'
import { goHome } from '../app/place'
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
    <div class="org-head"><div><h2>Plan a workshop or a class</h2><p>Choose lessons and send one link to your group. Print a plan for the day, all the answers and certificates.</p></div>
      <button type="button" class="btn" onClick={goHome}>Home page</button></div>
    <div class="gate-ways">
      <form onSubmit={go}><h3>I have a code</h3>
        <label class="org-field"><b>Your organiser code</b><input ref={input} class="gate-code" value={code} maxLength={LENGTH + 6} placeholder="ABCDE-23456" autocomplete="off" autocapitalize="characters" spellcheck={false}
          aria-invalid={wrong} aria-describedby="gate-say" onInput={e => { setCode(e.currentTarget.value.toUpperCase()); if (wrong) setState('ask') }} /></label>
        <p id="gate-say" class={wrong ? 'gate-bad' : ''} role="status">{state === 'busy' ? 'Checking...' : wrong ? SAY[state] : `The page stays open in this tab for ${HOURS} hours. After that it asks for the code again.`}</p>
        <button class="btn main" aria-disabled={state === 'busy'}>Open the organiser page</button>
        <p class="gate-ask">No code yet? Write to Mohd Iyad: <a href="mailto:mohdiyad26@gmail.com?subject=Banao%20organiser%20code">mohdiyad26@gmail.com</a></p></form>
      <section class="off"><h3>Banao Pro</h3><p>A subscription for organisers. With the Pro plan you get your own organiser code and can plan workshops whenever you like.</p><button type="button" class="btn" disabled>Not released yet</button></section>
    </div>
    <p class="gate-free">Learning stays free for everyone: all lessons, the workbench, and links from an organiser need no code.</p>
  </main>
}
