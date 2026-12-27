import { effect, signal, useSignal } from '@preact/signals'
import type { ComponentChildren } from 'preact'
import { useLayoutEffect, useRef } from 'preact/hooks'
import { codeBridge, say } from '../app/bridge'
import { board, code, frame, lang, run, shownProblems, speed, undo } from '../app/store'
import { createEditor, replaceCode, type CodeEditor } from './editor'
import { runningLine } from './runningLine'

/** Read out by screen readers */
const spoken = signal('')

/** `head`: what stands in place of the heading */
export function CodeBox({ resetTo, head }: { resetTo?: string | null; head?: ComponentChildren }) {
  const host = useRef<HTMLDivElement>(null), editor = useRef<CodeEditor | null>(null), changed = useSignal(false)
  const speak = (text: string) => { spoken.value = ''; requestAnimationFrame(() => { spoken.value = text }) }

  useLayoutEffect(() => {
    const ed = editor.current = createEditor(host.current!, speak), lines = runningLine(); let last = lines.clear(), shown = board.peek()
    const stops = [
      effect(() => { void code.value; void lang.value; void shownProblems.value; ed.sync(); ed.problems(shownProblems.value) }),
      effect(() => {
        const f = run.value === 'running' ? frame.value : null, pace = speed.value === 'line' ? 'each' : speed.value < 1 ? 'slow' : 'full'
        const mine = f?.boards?.[board.value ?? ''] ?? f; if (shown !== board.value) { shown = board.value; lines.clear() }
        const lit = f ? lines.frame(performance.now(), mine!.line, mine!.trail, pace) : lines.clear()
        if (lit !== last) { last = lit; ed.running(lit, pace !== 'full') }
      }),
    ]
    codeBridge.value = { find: ed.find, reveal: ed.reveal }
    return () => { stops.forEach(s => s()); codeBridge.value = null; ed.destroy(); editor.current = null; spoken.value = '' }
  }, [])
  useLayoutEffect(() => effect(() => { changed.value = resetTo != null && code.value !== resetTo }), [resetTo])

  const reset = (e: Event) => {
    if (resetTo == null) return
    replaceCode(resetTo); editor.current?.view.focus()
    say("The lesson's code is back.", e.currentTarget as Element, { label: 'Undo', do: () => { if (code.value === resetTo) undo() } })
    speak("The lesson's code is back. Press Control and Z to undo.")
  }
  return <>
    <div class="code-bar">{head || <h2>Code</h2>}{changed.value && <button type="button" class="code-btn" onClick={reset}>Reset code</button>}</div>
    <div class="code-box" data-guide="code" ref={host} onMouseDown={e => { if (e.target === host.current) { e.preventDefault(); editor.current?.view.focus() } }} />
    <p id="code-keys" class="code-sr">Press Tab to indent. To leave the box, press Escape, then Tab.</p>
    <p class="code-sr" role="status">{spoken.value}</p>
  </>
}
