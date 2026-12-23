import { effect } from '@preact/signals'
import { useLayoutEffect, useRef } from 'preact/hooks'
import { serialText } from '../app/store'

/** Calls `draw` with the printed text at most once per screen frame (or once every `gap` ms), and only when it changed */
export function useSerial(draw: (text: string) => void, gap = 0) {
  const latest = useRef(draw); latest.current = draw
  useLayoutEffect(() => {
    let raf = 0, timer = 0, last = -Infinity
    const go = () => { raf = timer = 0; last = performance.now(); latest.current(serialText.peek()) }
    const stop = effect(() => {
      void serialText.value; if (raf || timer) return
      const wait = last + gap - performance.now()
      if (wait > 0) timer = window.setTimeout(go, wait); else raf = requestAnimationFrame(go)
    })
    return () => { stop(); cancelAnimationFrame(raf); clearTimeout(timer) }
  }, [])
}
