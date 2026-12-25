import { useEffect, useRef, useState } from 'preact/hooks'
import { loading } from './load'
import { Logo } from './Logo'

declare global { interface Window { /** In index.html, where the wire starts to move before anything has arrived */ drawWire(svg: SVGSVGElement, x: number, a: number): void } }
/** How long the plug takes to its next place */
const STEP = 160
/** The Guide Wire is the bar. It wriggles towards the socket while files are coming, and plugs in when everything has arrived. */
export function Loading({ leaving }: { leaving: boolean }) {
  const { part, done, total, say, state } = loading.value, x = 40 + part * 516, [arrived, setArrived] = useState(false)
  useEffect(() => { if (state !== 'ready') return; const t = setTimeout(() => setArrived(true), 160); return () => clearTimeout(t) }, [state])
  const wire = useRef<SVGSVGElement>(null), now = useRef({ x: 40, a: 1 })
  useEffect(() => {
    const from = { ...now.current }, to = { x, a: state === 'loading' ? 1 : 0 }, start = performance.now(); let frame = 0
    const draw = () => {
      // On a busy computer this can still run once after the page has opened and the wire is gone
      if (!wire.current) return
      const p = Math.min(1, (performance.now() - start) / STEP), e = 1 - (1 - p) ** 3
      now.current = { x: from.x + (to.x - from.x) * e, a: from.a + (to.a - from.a) * e }
      window.drawWire(wire.current, now.current.x, now.current.a)
      if (p < 1 || to.a) frame = requestAnimationFrame(draw)
    }
    draw(); return () => cancelAnimationFrame(frame)
  }, [x, state])
  return <main class={`loading${leaving ? ' out' : ''}`}>
    <Logo lit={arrived} />
    <svg class="wire" ref={wire} viewBox="0 0 620 60" role="progressbar" aria-label="Loading" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(part * 100)}>
      <path d="M8 30H556" stroke="#D3C19F" stroke-width="3" stroke-dasharray="1 9" stroke-linecap="round" />
      <g fill="none"><path d="M0 30H26" stroke="#141A2C" stroke-width="11" /><path d="M0 30H26" stroke="#2A4BA0" stroke-width="7" /></g>
      <g transform="translate(40 30)"><path d="M10-2.5h20v5h-20z" fill="#D8D2C4" stroke="#141A2C" stroke-width="1.5" /><rect x="-16" y="-11" width="28" height="22" rx="4" fill="#2B3040" stroke="#141A2C" stroke-width="2" /></g>
      <rect x="566" y="8" width="46" height="44" rx="6" fill="#2B3040" stroke="#141A2C" stroke-width="2" /><rect x="566" y="24" width="16" height="12" fill="#0b0f1b" />
      <circle cx="597" cy="30" r="6" fill={arrived ? '#FBDC79' : '#4A5063'} stroke="#141A2C" stroke-width="1.5" />
    </svg>
    <div role="status">
      <p>{state === 'failed' ? `Banao could not download ${say}.` : arrived ? 'Ready' : 'Wiring up the simulator...'}</p>
      <p>{state === 'failed' ? 'Check the internet connection, then try again.' : state === 'ready' ? '' : `Loading ${say}, ${done} of ${total}`}</p>
    </div>
    {state === 'failed' && <button class="btn main" ref={b => b?.focus()} onClick={() => location.reload()}>Try again</button>}
  </main>
}
