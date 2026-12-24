// What a phone shows. Banao needs a big screen, so this page lets people try three parts with a thumb and then send the link to their computer.
// It loads nothing of the simulator.
import { render } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { MadeBy } from '../app/MadeBy'
import { Logo } from '../app/Logo'
import { PartPic } from '../app/PartPic'
import { table } from '../app/play'
import { PARTS } from '../parts'
import { codeIn } from '../live/code'
import '../styles/fonts.css'
import '../styles/tokens.css'
import './phone.css'

/** Part, its place and width in percent of the table, and its wire. Every wire starts behind the button and ends behind its part, so no end is ever in the open. */
const TOYS: [type: string, x: number, y: number, w: number, wire: string][] = [
  ['led', 15, 27, 15, 'M150 176H58a13 13 0 0 1-13-13V62'], ['motor', 50, 25, 27, 'M150 176V60'], ['oled', 82, 26, 28, 'M150 176H233a13 13 0 0 0 13-13V60'],
]
const SAY: [string, string][] = [
  ['Press the yellow button', 'Go on. Nothing can break.'],
  ['You lit an LED!', 'Press it again.'],
  ['Now the motor spins!', 'One more time.'],
  ['And it smiles back', 'Now build this yourself, with real code, on a computer.'],
]
const SECONDS = 14
/** Lessons without the challenges. A test keeps this number true, so that the page need not load the lessons. */
const LESSON_COUNT = 25, PART_COUNT = Object.keys(PARTS).length

const home = () => new URL(`./${location.hash}`, location.origin + location.pathname).href
const plainAddress = () => new URL('./', location.origin + location.pathname).href.replace(/^https?:\/\//, '').replace(/\/$/, '')

function Send({ about }: { about: string }) {
  const [said, setSaid] = useState(''), can = typeof navigator.share === 'function'
  const copy = async () => { try { await navigator.clipboard.writeText(home()); setSaid('Link copied. Paste it in a message to yourself.') } catch { setSaid(`Copy this address: ${home()}`) } }
  const share = async () => { try { await navigator.share({ title: 'Banao', text: about, url: home() }) } catch (e) { if ((e as Error).name !== 'AbortError') void copy() } }
  return <div class="ph-send">
    <button type="button" class="ph-go" onClick={can ? share : copy}>{can ? 'Send it to my computer' : 'Copy the link'}</button>
    <p>{can && <><button type="button" onClick={copy}>Copy the link</button> or </>}<a href={`mailto:?subject=${encodeURIComponent('Open Banao on my computer')}&body=${encodeURIComponent(`${about}\n\n${home()}`)}`}>email it to me</a></p>
    <p class="ph-said" role="status">{said}</p>
  </div>
}

const MORE: [type: string, title: string, text: string][] = [
  ['led', 'Never coded before?', `${LESSON_COUNT} lessons take you from your first LED to motors, screens and Wi-Fi.`],
  ['uno', 'Real code, real mistakes', 'Write Arduino code and run it. Burn an LED, and only the drawing is hurt.'],
  ['servo', 'Your own ideas', `${PART_COUNT} parts on an empty table, and a 3D view to look around.`],
]
/** One wire runs down beside the cards. It fills as the thumb scrolls, and each card it reaches wakes up. */
function Along() {
  const list = useRef<HTMLUListElement>(null), [lit, setLit] = useState(0)
  useEffect(() => {
    const ul = list.current!; let frame = 0
    const look = () => { frame = 0; const r = ul.getBoundingClientRect(), to = Math.max(0, Math.min(r.height, innerHeight * .72 - r.top)); ul.style.setProperty('--to', `${to}px`); setLit([...ul.children].filter(li => (li as HTMLElement).offsetTop + 34 <= to).length) }
    const soon = () => { frame ||= requestAnimationFrame(look) }
    look(); addEventListener('scroll', soon, { passive: true }); addEventListener('resize', soon); return () => { removeEventListener('scroll', soon); removeEventListener('resize', soon); cancelAnimationFrame(frame) }
  }, [])
  return <ul class="ph-along" ref={list}>{MORE.map(([type, title, text], i) => <li key={type} class={i < lit ? 'live' : ''}><span aria-hidden="true"><PartPic type={type} /></span><div><b>{title}</b><p>{text}</p></div></li>)}</ul>
}

function Phone() {
  const scene = useRef<HTMLDivElement>(null), play = useRef<ReturnType<typeof table> | null>(null), [n, setN] = useState(0), [on, setOn] = useState(false), rest = useRef(0), more = useRef<HTMLElement>(null)
  useEffect(() => { const t = play.current = table(scene.current!); return () => { t.stop(); clearTimeout(rest.current) } }, [])
  const push = (down: boolean) => { const b = scene.current!.querySelector('.ph-push')!; b.querySelector('.p-cap')?.setAttribute('opacity', down ? '0' : '1'); b.querySelector('.p-pressed')?.setAttribute('opacity', down ? '1' : '0') }
  const press = () => {
    const next = Math.min(TOYS.length, n + 1); setN(next); setOn(true)
    for (const [type] of TOYS.slice(0, next)) play.current!.give(type, SECONDS)
    clearTimeout(rest.current); rest.current = window.setTimeout(() => setOn(false), SECONDS * 1000)
    if ('vibrate' in navigator) navigator.vibrate(12)
  }
  const code = location.hash.startsWith('#c=') ? codeIn(location.hash) : null, project = location.hash.startsWith('#p=')
  const about = code ? `The link to my class in Banao. The class code is ${code}.` : project ? 'A circuit to open in Banao.' : 'Banao: wire a circuit, write real code and see what happens. Free, in the browser of a computer.'
  return <>
    <main>
      <section class="ph-top">
        <Logo />
        <div class="ph-say" role="status" key={n}><h1>{SAY[n][0]}</h1><p>{SAY[n][1]}</p></div>
        <div class="ph-table" data-lit={on || undefined} ref={scene}>
          <svg class="ph-wires" viewBox="0 0 300 220" aria-hidden="true">{TOYS.map(([type, , , , d], i) => <g key={type} class={i < n ? 'live' : ''}><path class="back" d={d} /><path class="front" d={d} /><path class="flow" d={d} /></g>)}</svg>
          {TOYS.map(([type, x, y, w], i) => <div key={type} class={`toy${i < n ? ' live' : ''}`} data-type={type} style={{ left: `${x}%`, top: `${y}%`, width: `${w}%` }}><PartPic type={type} /></div>)}
          <button type="button" class={`ph-push${n ? '' : ' first'}`} aria-label="Press the button" onPointerDown={() => push(true)} onPointerUp={() => push(false)} onPointerCancel={() => push(false)} onPointerLeave={() => push(false)} onClick={press}><PartPic type="button" /></button>
        </div>
        <div class="ph-only"><h2>This site works only on desktop</h2><p>{code ? <>Your class is ready. Open the link on a laptop or computer, or use the class code <b>{code}</b>.</> : project ? 'Somebody shared a circuit with you. Open the link on a laptop or computer to see it work.' : 'Wiring and code need room. Open it on a laptop or computer.'}</p></div>
        <Send about={about} />
        <a class="ph-down" href="#more" onClick={e => { e.preventDefault(); more.current!.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }) }}>See what it is<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m4 7.5 6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" /></svg></a>
      </section>
      <section class="ph-more" ref={more}>
        <h2>This is what opens on your computer</h2>
        <figure class="ph-screen"><img src="phone.webp" width="1101" height="760" loading="lazy" alt="Banao on a computer: a circuit in 3D on the left, and the code that runs it on the right." /></figure>
        <Along />
        <p class="ph-free">Free. No account. Nothing to install.</p>
        <p class="ph-type">Or type this on your computer:<b>{plainAddress()}</b></p>
        <Send about={about} />
      </section>
    </main>
    <footer><p>Banao is independent and not endorsed by Arduino.</p><p><MadeBy /></p></footer>
  </>
}
render(<Phone />, document.getElementById('root')!)
