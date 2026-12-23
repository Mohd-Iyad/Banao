import type { ComponentChildren } from 'preact'
import { useLayoutEffect, useRef } from 'preact/hooks'

/** The browser's own modal window: it keeps the focus inside, closes with Esc and gives the focus back */
export function Dialog({ title, close, wide, children }: { title: string; close: () => void; wide?: boolean; children: ComponentChildren }) {
  const box = useRef<HTMLDialogElement>(null), press = useRef<EventTarget | null>(null)
  useLayoutEffect(() => { const d = box.current!; d.showModal(); return () => d.close() }, [])
  return (
    <dialog ref={box} class={`save-dialog${wide ? ' wide' : ''}`} aria-label={title} onClose={close}
      onPointerDown={e => { press.current = e.target }} onClick={e => { if (e.target === box.current && press.current === box.current) box.current!.close() }}>
      <div class="save-inside">
        <div class="save-head"><h2>{title}</h2><button type="button" class="save-btn" onClick={() => box.current!.close()}>Close</button></div>
        {children}
      </div>
    </dialog>
  )
}
