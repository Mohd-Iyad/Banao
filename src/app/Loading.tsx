import { useEffect, useState } from 'preact/hooks'
import { canSkip3D, loading } from './load'
import { Logo } from './Logo'

/** The Guide Wire is the bar: its plug reaches the socket when everything has arrived */
export function Loading({ onSkip, leaving }: { onSkip: () => void; leaving: boolean }) {
  const { part, done, total, say, state } = loading.value, [slow, setSlow] = useState(false), x = 40 + part * 516, [arrived, setArrived] = useState(false)
  useEffect(() => { if (state !== 'ready') return; const t = setTimeout(() => setArrived(true), 160); return () => clearTimeout(t) }, [state])
  useEffect(() => { const t = setTimeout(() => setSlow(true), 10_000); return () => clearTimeout(t) }, [])
  return <main class={`loading${leaving ? ' out' : ''}`}>
    <Logo lit={arrived} />
    <svg class="wire" viewBox="0 0 620 60" role="progressbar" aria-label="Loading" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(part * 100)}>
      <path d="M8 30H556" stroke="#D3C19F" stroke-width="3" stroke-dasharray="1 9" stroke-linecap="round" />
      <svg x="0" y="0" width={620} height="60" class="cut"><g class="cable" style={{ transform: `translateX(${x - 556}px)` }}>
        <path d="M-560 30H542" stroke="#141A2C" stroke-width="11" /><path d="M-560 30H542" stroke="#2A4BA0" stroke-width="7" />
        <path d="M566 27.5h20v5h-20z" fill="#D8D2C4" stroke="#141A2C" stroke-width="1.5" /><rect x="540" y="19" width="28" height="22" rx="4" fill="#2B3040" stroke="#141A2C" stroke-width="2" />
      </g></svg>
      <rect x="566" y="8" width="46" height="44" rx="6" fill="#2B3040" stroke="#141A2C" stroke-width="2" /><rect x="566" y="24" width="16" height="12" fill="#0b0f1b" />
      <circle cx="597" cy="30" r="6" fill={arrived ? '#FBDC79' : '#4A5063'} stroke="#141A2C" stroke-width="1.5" />
    </svg>
    <div role="status">
      <p>{state === 'failed' ? `Banao could not download ${say}.` : arrived ? 'Ready' : 'Wiring up the simulator...'}</p>
      <p>{state === 'failed' ? 'Check the internet connection, then try again.' : state === 'ready' ? '' : `Loading ${say}, ${done} of ${total}`}</p>
    </div>
    {state === 'failed' && <button class="btn main" ref={b => b?.focus()} onClick={() => location.reload()}>Try again</button>}
    {state === 'loading' && slow && canSkip3D.value && <button class="btn" onClick={onSkip}>Start without 3D</button>}
  </main>
}
