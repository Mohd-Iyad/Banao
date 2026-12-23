// The first page: the logo in the middle, parts lying around it like on a messy table, and the two ways in. The parts can be pushed around.
import { useEffect, useRef, useState } from 'preact/hooks'
import { MadeBy, VersionName } from './FootBar'
import { Logo } from './Logo'
import { PartPic } from './PartPic'
import { choose, goCredits, goOrganise, type Way } from './place'

/** Part, place in percent of the page, width in pixels, turn in degrees. `edge`: also shown on slim pages */
const TOYS: [type: string, x: number, y: number, w: number, turn: number, edge?: boolean][] = [
  ['uno', 11, 19, 190, -9, true], ['led', 30, 13, 40, 14], ['buzzer', 47, 9, 58, -8], ['hcsr04', 66, 13, 134, 7, true], ['servo', 89, 20, 84, 16],
  ['potentiometer', 6, 53, 74, -14], ['resistor', 17, 70, 92, 24], ['oled', 93, 52, 88, -10],
  ['button', 12, 88, 56, 12, true], ['rgbled', 25, 88, 40, -16], ['motor', 75, 88, 86, -12, true], ['esp32', 89, 82, 92, 18],
]
const WAYS: [Way, string, string, string, string][] = [
  ['workshop', 'Workshop', 'Learn step by step. Lessons show you what to do.', 'led', 'Go to the workshop'],
  ['advanced', 'Advanced', 'An empty table. Build your own circuits and write code.', 'uno', 'Go to the workbench'],
]

function Toy({ type, x, y, w, turn, edge, n }: { type: string; x: number; y: number; w: number; turn: number; edge?: boolean; n: number }) {
  const el = useRef<HTMLDivElement>(null), at = useRef({ x: 0, y: 0 }), [poked, poke] = useState(0)
  const down = (e: PointerEvent) => {
    const t = el.current!, from = { x: e.clientX - at.current.x, y: e.clientY - at.current.y }; t.setPointerCapture(e.pointerId); t.classList.add('held')
    const move = (m: PointerEvent) => { at.current = { x: m.clientX - from.x, y: m.clientY - from.y }; t.style.translate = `${at.current.x}px ${at.current.y}px` }
    const up = () => { t.classList.remove('held'); t.removeEventListener('pointermove', move); t.removeEventListener('lostpointercapture', up); poke(i => i + 1) }
    t.addEventListener('pointermove', move); t.addEventListener('lostpointercapture', up)
  }
  return <div ref={el} class={`toy${edge ? '' : ' wide-only'}`} style={{ left: `${x}%`, top: `${y}%`, width: `${w}px`, '--turn': `${turn}deg`, '--n': n }} onPointerDown={down}><div key={poked} class={poked ? 'poked' : ''}><PartPic type={type} /></div></div>
}

export function Home() {
  const [ask, setAsk] = useState(!!history.state?.ask), title = useRef<HTMLHeadingElement>(null)
  // The question is a step of its own, so the browser's Back button returns from it too
  useEffect(() => { const back = (e: PopStateEvent) => setAsk(!!e.state?.ask); addEventListener('popstate', back); return () => removeEventListener('popstate', back) }, [])
  const open = () => { history.pushState({ screen: 'hello', lesson: null, ask: true }, ''); setAsk(true) }
  const back = () => { if (history.state?.ask) history.back(); else setAsk(false) }
  useEffect(() => { if (ask) title.current?.focus() }, [ask])
  return <main class="home">
    <div class="toys" aria-hidden="true">
      <svg class="loop" viewBox="0 0 100 100" preserveAspectRatio="none">{['back', 'front'].map(c => <path key={c} class={c} d="M-2 34C4 6 22 30 34 16S58 2 70 18S98 8 95 38S99 66 90 82S72 97 62 84S36 98 26 84S4 98 5 72S9 52 -2 58" />)}</svg>
      {TOYS.map(([type, x, y, w, turn, edge], n) => <Toy key={type} {...{ type, x, y, w, turn, edge, n }} />)}
    </div>
    <div class="middle">
      <h1 class="sr" tabIndex={-1}>Banao home page</h1><Logo />
      {ask ? <><h2 ref={title} tabIndex={-1}>Where do you want to go?</h2>
        <div class="ways">{WAYS.map(([id, name, about, part, go]) => <button type="button" key={id} onClick={() => choose(id)}><PartPic type={part} /><b>{name}</b><span>{about}</span><em>{go}</em></button>)}</div>
          <div class="more-ways"><button type="button" class="btn" onClick={back}>Back</button><button type="button" class="btn teach" onClick={goOrganise}>Teaching a group? Plan a workshop</button></div></>
        : <><p>Wire a circuit, write real code and see what happens.</p><button type="button" class="btn main go" onClick={open}>Let's build</button>
          <button type="button" class="btn teach" onClick={goOrganise}>Teaching a group? Plan a workshop</button></>}
    </div>
    <footer class="fine"><span>Banao is independent and not endorsed by Arduino. <button type="button" class="link" onClick={goCredits}>Credits and licences</button></span><VersionName /><MadeBy /></footer>
  </main>
}
