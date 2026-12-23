import { useSignal } from '@preact/signals'
import { useLayoutEffect, useRef } from 'preact/hooks'
import { LONGEST, toLines } from './serial'
import { useSerial } from './useSerial'

const ROW = 22

/** The printed lines. Only the ones on screen are in the page, so thousands of lines cost nothing. */
export function SerialText() {
  const scroller = useRef<HTMLDivElement>(null), space = useRef<HTMLDivElement>(null), rows = useRef<HTMLDivElement>(null)
  const away = useSignal(false), now = useRef({ lines: [] as string[], text: '' })

  const paint = () => {
    const box = scroller.current, list = rows.current; if (!box || !list) return
    const { lines } = now.current, first = Math.max(0, Math.floor(box.scrollTop / ROW) - 1), count = Math.min(lines.length - first, Math.ceil(box.clientHeight / ROW) + 3)
    while (list.children.length < count) list.append(document.createElement('div'))
    while (list.children.length > Math.max(0, count)) list.lastChild!.remove()
    for (let i = 0; i < count; i++) { const l = lines[first + i], shown = l.length > LONGEST ? l.slice(0, LONGEST) + '...' : l, el = list.children[i]; if (el.textContent !== shown) el.textContent = shown }
    list.style.transform = `translateY(${first * ROW}px)`
  }
  const newest = () => {
    const box = scroller.current; if (!box) return; now.current.lines = toLines(now.current.text)
    space.current!.style.height = `${now.current.lines.length * ROW}px`; box.scrollTop = box.scrollHeight; paint()
  }
  const show = (text: string) => { now.current.text = text; if (!text) away.value = false; if (!away.value) newest() }
  useSerial(show)
  useLayoutEffect(() => { const seen = new ResizeObserver(() => away.value ? paint() : newest()); seen.observe(scroller.current!); return () => seen.disconnect() }, [])

  /** While someone reads older lines the list stands still, whatever arrives */
  const scrolled = () => { const b = scroller.current; if (!b) return; away.value = b.scrollTop + b.clientHeight < b.scrollHeight - 6; paint() }
  return <div class="serial-text">
    <div class="serial-lines" ref={scroller} onScroll={scrolled} tabIndex={0} role="region" aria-label="Printed text"><div ref={space}><div ref={rows} /></div></div>
    {away.value && <button type="button" class="code-btn serial-jump" onClick={() => { away.value = false; newest(); scroller.current!.focus({ preventScroll: true }) }}>Jump to newest</button>}
  </div>
}
