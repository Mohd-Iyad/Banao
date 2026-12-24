// The first page: the logo in the middle, parts lying around it like on a messy table, and the two ways in. The parts can be pushed around, and they work: the yellow button gives them power.
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { PageFoot } from './FootBar'
import { Logo } from './Logo'
import { PartPic } from './PartPic'
import { openClass, codeIn, seat } from '../live/student'
import { why } from '../live/ask'
import { Back } from './Back'
import { plan } from '../lessons/state'
import { choose, goClass, goOrganise } from './place'
import { run, table } from './play'

/** Part, place in percent of the page, width in pixels, turn in degrees. `edge`: also shown on slim pages */
const TOYS: [type: string, x: number, y: number, w: number, turn: number, edge?: boolean][] = [
  ['uno', 11, 19, 190, -9, true], ['led', 30, 12, 52, 14], ['buzzer', 47, 9, 58, -8], ['hcsr04', 66, 13, 134, 7, true], ['servo', 89, 20, 104, 16],
  ['potentiometer', 6, 53, 74, -14], ['resistor', 17, 70, 92, 24], ['oled', 93, 52, 104, -10],
  ['button', 12, 87, 74, 12, true], ['rgbled', 27, 87, 52, -16], ['motor', 75, 86, 104, -12, true], ['esp32', 89, 82, 92, 18],
]
type To = 'workshop' | 'class' | 'advanced'
type Step = 'ways' | 'join' | null
const WAYS: [To, string, string, string, string][] = [
  ['workshop', 'Workshop', 'Learn by yourself. Lessons show you what to do.', 'led', 'Go to the workshop'],
  ['class', 'Join a class', 'Your teacher gave you a code or a link.', 'servo', 'Type the code'],
  ['advanced', 'Advanced', 'An empty table. Build your own circuits and write code.', 'uno', 'Go to the workbench'],
]
const stepOf = (s: { ask?: Step } | null): Step => s?.ask ?? null

/** The page greets once in a tab. After that it waits for the button. */
let greeted = false

function Toy({ type, x, y, w, turn, edge, n, power }: { power: (type: string, seconds: number) => void; type: string; x: number; y: number; w: number; turn: number; edge?: boolean; n: number }) {
  const el = useRef<HTMLDivElement>(null), at = useRef({ x: 0, y: 0 }), [poked, poke] = useState(0)
  const down = (e: PointerEvent) => {
    if (e.button) return
    const button = type === 'button', press = (down: boolean) => pushed(el.current!, down)
    if (button) { press(true); power('*', 60) }
    const t = el.current!, from = { x: e.clientX - at.current.x, y: e.clientY - at.current.y }; t.setPointerCapture(e.pointerId); t.classList.add('held')
    const move = (m: PointerEvent) => { at.current = { x: m.clientX - from.x, y: m.clientY - from.y }; t.style.translate = `${at.current.x}px ${at.current.y}px` }
    const up = () => { t.classList.remove('held'); t.removeEventListener('pointermove', move); t.removeEventListener('lostpointercapture', up); if (button) { press(false); power('*', -4) } else { poke(i => i + 1); power(type, 2.4) } }
    t.addEventListener('pointermove', move); t.addEventListener('lostpointercapture', up)
  }
  return <div ref={el} data-type={type} class={`toy${edge ? '' : ' wide-only'}`} style={{ left: `${x}%`, top: `${y}%`, width: `${w}px`, '--turn': `${turn}deg`, '--n': n }} onPointerDown={down}><div key={poked} class={poked ? 'poked' : ''}><PartPic type={type} /></div></div>
}
const pushed = (el: HTMLElement, down: boolean) => { el.querySelector('.p-cap')?.setAttribute('opacity', down ? '0' : '1'); el.querySelector('.p-pressed')?.setAttribute('opacity', down ? '1' : '0') }

export function Home() {
  const [ask, setAsk] = useState<Step>(stepOf(history.state)), title = useRef<HTMLHeadingElement>(null), toys = useRef<HTMLDivElement>(null), play = useRef<ReturnType<typeof table> | null>(null), [tried, setTried] = useState(false)
  useLayoutEffect(() => { const t = play.current = table(toys.current!), hello = greeted ? 0 : window.setTimeout(() => { greeted = true; t.give('*', 3) }, 1500); return () => { clearTimeout(hello); t.stop() } }, [])
  const power = (type: string, seconds: number) => { if (type === '*') setTried(true); play.current?.give(type, seconds) }
  const wake = (e: { currentTarget: Element }, type: string, on: boolean) => run(e.currentTarget.querySelector('svg'), type, 0, on ? 1 : 0)
  // The question is a step of its own, so the browser's Back button returns from it too
  useEffect(() => { const back = (e: PopStateEvent) => setAsk(stepOf(e.state)); addEventListener('popstate', back); return () => removeEventListener('popstate', back) }, [])
  const open = (step: Step) => { history.pushState({ screen: 'hello', lesson: null, ask: step, step: true }, ''); setAsk(step) }
  // Somebody who came back from another page has that page before this one in the history
  const back = () => { if (history.state?.step) history.back(); else { history.replaceState({ screen: 'hello', lesson: null }, ''); setAsk(null) } }
  const s = seat.value, mine = s?.me && !s.over ? s : null, klass = mine && (mine.aside?.title ?? plan.value?.title)
  const ways = WAYS.map(w => w[0] === 'class' && mine ? ['class', klass || 'Your class', `You are in this class as ${mine.name}.`, 'servo', 'Go to my class'] as typeof w : w)
  const take = (to: To) => { if (to !== 'class') choose(to); else if (mine) goClass(); else open('join') }
  useEffect(() => { if (ask === 'ways') title.current?.focus() }, [ask])
  return <main class="home">
    <div class="toys" ref={toys} aria-hidden="true">
      <svg class="loop" viewBox="0 0 100 100" preserveAspectRatio="none">{['back', 'front', 'flow'].map(c => <path key={c} class={c} d="M-2 34C4 6 22 30 34 16S58 2 70 18S98 8 95 38S99 66 90 82S72 97 62 84S36 98 26 84S4 98 5 72S9 52 -2 58" />)}</svg>
      {TOYS.map(([type, x, y, w, turn, edge], n) => <Toy key={type} {...{ type, x, y, w, turn, edge, n, power }} />)}
      <span class={`press-me${tried ? ' gone' : ''}`}>Press the button</span>
    </div>
    <div class="middle">
      <h1 class="sr" tabIndex={-1}>Banao home page</h1><Logo />
      {ask === 'join' ? <JoinCode back={back} /> : ask ? <><h2 ref={title} tabIndex={-1}>Where do you want to go?</h2>
        <div class="ways">{ways.map(([id, name, about, part, go]) => <button type="button" key={id} onClick={() => take(id)} onPointerEnter={e => wake(e, part, true)} onPointerLeave={e => wake(e, part, false)} onFocus={e => wake(e, part, true)} onBlur={e => wake(e, part, false)}><PartPic type={part} /><b>{name}</b><span>{about}</span><em>{go}</em></button>)}</div>
          <div class="more-ways"><Back to="Back" go={back} /><button type="button" class="btn teach" onClick={goOrganise}>Teaching a group? Plan a workshop <i class="pro-chip">Pro</i></button></div></>
        : <><p>Wire a circuit, write real code and see what happens.</p><button type="button" class="btn main go" onClick={() => open('ways')}>Let's build</button>
          <button type="button" class="btn teach" onClick={goOrganise}>Teaching a group? Plan a workshop <i class="pro-chip">Pro</i></button></>}
    </div>
    <PageFoot />
  </main>
}

/** The code of a class. The name comes on the next page, where the student also sees which class it is. */
function JoinCode({ back }: { back: () => void }) {
  const [code, setCode] = useState(''), [no, setNo] = useState(''), [busy, setBusy] = useState(false), input = useRef<HTMLInputElement>(null)
  useEffect(() => { input.current?.focus({ preventScroll: true }) }, [])
  const go = async (e: Event) => {
    e.preventDefault(); if (busy) return
    const id = codeIn(code); if (!id) { setNo(why('code')); return input.current!.focus() }
    setBusy(true); const error = await openClass(id); setBusy(false); if (error) { setNo(why(error)); input.current?.select() } else goClass()
  }
  return <form class="by-code" onSubmit={go} noValidate><h2>Join a class</h2>
    <label for="class-code"><b>Type the class code</b></label>
    <input id="class-code" ref={input} value={code} placeholder="K7P4QM" autocomplete="off" autocapitalize="characters" spellcheck={false} aria-invalid={!!no} aria-describedby="class-say" onInput={e => { const v = e.currentTarget.value; setCode(v.includes('#') ? codeIn(v) ?? v : v.toUpperCase()); setNo('') }} />
    <p id="class-say" class={no ? 'bad' : ''} role={no ? 'alert' : undefined}>{no || 'Your teacher has the code. You can also paste the link here.'}</p>
    <div><Back to="Back" go={back} /><button class="btn main" aria-disabled={busy}>{busy ? 'Looking...' : 'Find my class'}</button></div></form>
}
