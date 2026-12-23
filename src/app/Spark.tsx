import { useLayoutEffect, useRef } from 'preact/hooks'
import { PartPic } from './PartPic'
import { run } from './play'

/** Something is finished: power runs through a wire once, and the light goes on */
export function Spark({ wire = true }: { wire?: boolean }) {
  const el = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => { const svg = el.current?.querySelector('.spark-led svg:not(.rays)'), quick = matchMedia('(prefers-reduced-motion: reduce)').matches, t = setTimeout(() => run(svg, 'led', 0, 1), quick || !wire ? 0 : 420); return () => clearTimeout(t) }, [])
  return <span ref={el} class={`spark${wire ? '' : ' alone'}`} aria-hidden="true">
    {wire && <svg class="spark-wire" viewBox="0 0 200 40" preserveAspectRatio="none">{['back', 'front'].map(c => <path key={c} class={c} pathLength={1} d="M0 20C40 -4 60 44 104 20S170 8 200 20" />)}</svg>}
    <span class="spark-led"><svg class="rays" viewBox="-50 -50 100 100">{Array.from({ length: 10 }, (_, i) => <path key={i} d="M0 -30V-43" transform={`rotate(${i * 36})`} stroke={['#E57800', '#2A4BA0', '#21886E', '#BA3627', '#8865A0'][i % 5]} />)}</svg><PartPic type="led" /></span></span>
}
