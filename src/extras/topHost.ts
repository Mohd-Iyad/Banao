import { useLayoutEffect, useState } from 'preact/hooks'
import { nudge } from '../app/bridge'
import { screen } from '../app/store'

/** A place on top of the circuit. The drawing under it gets smaller, so that nothing is hidden. */
export function useTopHost(on: boolean): HTMLElement | null {
  const [host, setHost] = useState<HTMLElement | null>(null)
  useLayoutEffect(() => {
    const stage = on && screen.value === 'bench' ? document.querySelector<HTMLElement>('.stage') : null; if (!stage) return
    const el = document.createElement('div'); el.className = 'ex-hunt-host'; stage.append(el); setHost(el)
    const o = new ResizeObserver(() => { stage.style.setProperty('--hunt', `${el.offsetHeight}px`); nudge() }); o.observe(el)
    return () => { o.disconnect(); el.remove(); stage.style.removeProperty('--hunt'); setHost(null); nudge() }
  }, [on, screen.value])
  return host
}
