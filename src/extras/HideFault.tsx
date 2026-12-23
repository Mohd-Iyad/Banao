// Hide a fault: choosing how hard it is, and the bar above the circuit while someone is looking
import { createPortal } from 'preact/compat'
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { Rich } from '../app/Rich'
import { nudge } from '../app/bridge'
import { screen } from '../app/store'
import { Dialog } from '../save/Dialog'
import { cancelHiding, hiding, type Hunt, hunt, nextHint, pointAt, secondsOf, showAnswer, startHunt, stopHunt } from './hunt'
import type { Level } from './mistakes'

const CHOICES: [Level, string, string][] = [['easy', 'Easy', 'One wire is wrong'], ['medium', 'Medium', 'A wire or a part is wrong'], ['hard', 'Hard', 'A wire, a part or the code is wrong']]

export function HideDialog({ close }: { close: () => void }) {
  const [why, setWhy] = useState<string | null>(null), busy = hiding.value
  const go = async (l: Level) => { setWhy(null); const no = await startHunt(l); if (no) setWhy(no); else if (hunt.peek()) close() }
  useEffect(() => cancelHiding, [])
  return <Dialog title="Hide a fault" close={close}>
    <p class="save-lead">Banao changes one small thing in your circuit. Then you, or a friend, try to find it. Your own circuit comes back when you stop.</p>
    {why && <p class="ex-why" role="alert">{why}</p>}
    {busy ? <div class="ex-busy" role="status"><span class="ex-dots" aria-hidden="true"><i /><i /><i /></span><p>Hiding a fault and testing that it can be found. This takes a few seconds.</p><button type="button" class="btn" onClick={cancelHiding}>Cancel</button></div>
      : <div class="ex-levels">{CHOICES.map(([l, name, about]) => <button type="button" key={l} onClick={() => void go(l)}><b>{name}</b><span>{about}</span></button>)}</div>}
    <p class="ex-small">Nothing burns: every hidden fault is safe and can be repaired.</p>
  </Dialog>
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
const plural = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`
function Clock({ h }: { h: Hunt }) {
  const [, tick] = useState(0); useEffect(() => { if (h.took !== null) return; const t = setInterval(() => tick(n => n + 1), 1000); return () => clearInterval(t) }, [h.took])
  return <span class="ex-clock" role="timer" aria-label="Time">{clock(secondsOf(h))}</span>
}
const SAID = { looking: 'Click Run and watch. Repair it, then click Run again.', checking: 'Checking your repair...', 'not yet': 'Not yet. It still does something different from before.' }

/** The Guide Wire starts at the element marked "problems". Here it starts at this bar, so that it does not run across the buttons. */
function Bar({ h }: { h: Hunt }) {
  const [busy, setBusy] = useState(false), [why, setWhy] = useState<string | null>(null), { hints, answer } = h.mistake, over = h.state === 'found' || h.state === 'answer', now = h.hints ? hints[h.hints - 1] : null
  const again = async () => { setBusy(true); setWhy(await startHunt(h.level, h.original)); setBusy(false) }
  return <section class={`ex-hunt${h.state === 'found' ? ' found' : ''}`} aria-label="Find the fault" data-guide="problems">
    <div class="ex-hunt-row"><h2>{h.state === 'found' ? 'You found it!' : h.state === 'answer' ? 'Here is the answer' : 'Something is wrong. Can you find it?'}</h2><Clock h={h} /><span class="ex-tries">{plural(h.tries, 'try', 'tries')}</span></div>
    <div class="ex-hunt-row"><div class="ex-hunt-say" role="status">
      {why ? <p>{why}</p> : h.state === 'found' ? <p>It took {clock(secondsOf(h))}, {plural(h.tries, 'try', 'tries')} and {h.hints ? plural(h.hints, 'hint') : 'no hints'}. The fault was: <Rich>{hints[1].say}</Rich></p>
        : h.state === 'answer' ? <p><Rich>{answer.say}</Rich> <button type="button" class="link" onClick={() => pointAt(answer)}>Show me</button></p>
          : <>{(h.state !== 'looking' || !now) && <p class={h.state === 'not yet' ? 'ex-no' : ''}>{SAID[h.state]}</p>}{now && <p><b>Hint {h.hints} of 3:</b> <Rich>{now.say}</Rich> {now.point && <button type="button" class="link" onClick={() => pointAt(now)}>Show me</button>}</p>}</>}
    </div>
      <span class="ex-hunt-acts">{over ? <><button type="button" class="btn small" disabled={busy} onClick={() => void again()}>{busy ? 'Hiding...' : 'Hide another one'}</button><button type="button" class="btn small main" onClick={stopHunt}>Back to my circuit</button></>
        : <><button type="button" class="btn small" disabled={h.hints > 2} onClick={nextHint}>{h.hints ? h.hints > 2 ? 'No more hints' : 'Another hint' : 'Give me a hint'}</button><button type="button" class="btn small" onClick={showAnswer}>Show the answer</button><button type="button" class="btn small" title="Stop looking. Your own circuit comes back." onClick={stopHunt}>Stop looking</button></>}</span></div>
  </section>
}

/** Sits on top of the circuit and makes the drawing under it smaller, so that it hides nothing */
export function HuntBar() {
  const h = hunt.value, [host, setHost] = useState<HTMLElement | null>(null), box = useRef<HTMLElement | null>(null)
  useLayoutEffect(() => {
    const stage = h && screen.value === 'bench' ? document.querySelector<HTMLElement>('.stage') : null; if (!stage) return
    const el = document.createElement('div'); el.className = 'ex-hunt-host'; stage.append(el); box.current = el; setHost(el)
    const o = new ResizeObserver(() => { stage.style.setProperty('--hunt', `${el.offsetHeight}px`); nudge() }); o.observe(el)
    return () => { o.disconnect(); el.remove(); stage.style.removeProperty('--hunt'); setHost(null); nudge() }
  }, [!!h, screen.value])
  return h && host ? createPortal(<Bar h={h} />, host) : null
}
