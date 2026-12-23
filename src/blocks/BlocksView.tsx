import { effect, signal, useSignal } from '@preact/signals'
import { useLayoutEffect, useRef } from 'preact/hooks'
import { stepBack, stepForward } from '../app/actions'
import { say } from '../app/bridge'
import { canRedo, canUndo, code, frame, problems, project, run, serialText, shownProblems, speed } from '../app/store'
import { Divider } from '../code/Divider'
import { runningLine } from '../code/runningLine'
import { SerialArea, type Volts } from '../code/SerialArea'
import { Switch } from '../code/Switch'
import { createViewer } from '../code/viewer'
import { type Blocks, createBlocks } from './editor'
import { showCode } from './side'
import './blocks.css'

const USUAL = 61
const share = signal(USUAL)
/** What shows under the blocks when there is no room for both */
const under = signal<'code' | 'serial'>('code')

/** The marks on the lines of the code and on the blocks belong together, so one place sets both */
function follow(b: Blocks, host: HTMLElement) {
  const viewer = createViewer(host, 'The code your blocks make'), lines = runningLine(); let lit = lines.clear(), shown = ''
  /** Which block wrote a line. Only true while the code on the page is what the blocks make. */
  const owner = (n: number) => { const m = b.made.value; return m && (m.code === code.value || !project.value.blocks) ? m.owner[n - 1] ?? null : null }
  const stops = [
    effect(() => {
      const m = b.made.value, text = project.value.blocks || !m ? code.value : m.code; if (text === shown) return
      // A message belongs to the code it was made for
      if (shown && shownProblems.peek().length) problems.value = []
      shown = text; viewer.text(text)
    }),
    effect(() => { const id = b.picked.value, m = b.made.value, all = id && m?.lines.get(id) || [], own = all.filter(n => m!.owner[n - 1] === id); viewer.mark(all, own.length ? own : all) }),
    effect(() => { const list = shownProblems.value; viewer.problems(list); b.bad(list.flatMap(p => owner(p.line) ?? [])); if (list.length) under.value = 'code' }),
    effect(() => {
      const f = run.value === 'running' ? frame.value : null, pace = speed.value === 'line' ? 'each' : speed.value < 1 ? 'slow' : 'full'
      const next = f ? lines.frame(performance.now(), f.line, f.trail, pace) : lines.clear()
      if (next !== lit) { lit = next; viewer.running(lit, pace !== 'full'); b.now(lit.line === null ? [] : [owner(lit.line)].filter(x => x !== null)) }
    }),
  ]
  return () => { stops.forEach(s => s()); viewer.destroy() }
}

const Icon = ({ d }: { d: string }) => <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={d} /></svg>

export function BlocksView({ volts }: { volts?: Volts }) {
  const table = useRef<HTMLDivElement>(null), bin = useRef<HTMLButtonElement>(null), text = useRef<HTMLDivElement>(null), api = useSignal<Blocks | null>(null), b = api.value
  useLayoutEffect(() => {
    const made = api.value = createBlocks(table.current!, bin.current!), stop = follow(made, text.current!)
    // The first words that the program prints come into view, but only once for each Run
    let printed = !!serialText.peek(); const watch = effect(() => { const some = !!serialText.value; if (some && !printed && speed.peek() !== 'line') under.value = 'serial'; printed = some })
    return () => { watch(); stop(); made.destroy() }
  }, [])

  const keys = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase(), back = k === 'z' && !e.shiftKey, on = k === 'y' || (k === 'z' && e.shiftKey)
    if (!(e.ctrlKey || e.metaKey) || e.altKey || !(back || on) || (e.target as Element).matches('input, textarea')) return
    e.preventDefault(); e.stopPropagation(); if (!(back ? canUndo : canRedo).value) return
    const { blocks } = project.value, now = code.value; if (back) stepBack(); else stepForward()
    if (project.value.blocks === blocks && code.value === now) say(`That ${back ? 'undid' : 'brought back'} a change to the circuit, not the blocks.`, table.current!, { label: 'Put it back', do: back ? stepForward : stepBack })
  }
  const remove = () => { if (!b?.remove()) say('Drag a block here to delete it. Or click a block first, then this bin.', bin.current!) }

  return <>
    <div class="code-bar" onKeyDownCapture={keys}><Switch />
      <div class="bb-zoom" role="group" aria-label="Size of the blocks"><button type="button" class="code-btn" aria-label="Make the blocks smaller" title="Smaller" onClick={() => b?.zoom(-1)}><Icon d="M5 10h10" /></button><button type="button" class="code-btn" aria-label="Make the blocks bigger" title="Bigger" onClick={() => b?.zoom(1)}><Icon d="M5 10h10M10 5v10" /></button></div></div>
    <div class="bb-top" onKeyDownCapture={keys} style={{ '--share': share.value }}>
      <div class="bb-table" ref={table} inert={!!b?.broken.value} />
      <button type="button" class="bb-bin" ref={bin} aria-label="Bin: delete the block you clicked" title="Drag a block here to delete it" onPointerDown={() => b?.remember()} onKeyDown={() => b?.remember()} onClick={remove}><svg viewBox="0 0 32 32" width="34" height="34" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><g class="bb-lid"><path d="M6 9h20M12.5 9V6h7v3" /></g><path d="M8.5 12.5 10 27h12l1.5-14.5M14 16v7M18 16v7" /></svg></button>
      {b?.empty.value && !b.broken.value && <div class="bb-hint"><p>Pick a group on the left. Drag a block under <b>forever</b>.</p><button type="button" class="btn small" onClick={() => b.startWith('blink')}>Or start with a blinking light</button></div>}
      {b?.broken.value && <div class="bb-broken" role="alert"><h3>These blocks cannot be read</h3><p>They are damaged, or a newer Banao made them. The code is still here.</p>
        <button type="button" class="btn main" onClick={showCode}>Stay with the code</button><button type="button" class="btn" onClick={() => b.startWith('fresh')}>Start with new blocks</button><p class="code-ask-after">New blocks replace the code. Undo brings it back.</p></div>}
    </div>
    <Divider share={share} usual={USUAL} head={48} what="blocks" />
    <div class={`bb-under show-${under.value}`} style={{ '--share': 100 - share.value }}>
      <div class="code-seg bb-tabs" role="group" aria-label="Show under the blocks"><button type="button" aria-pressed={under.value === 'code'} onClick={() => { under.value = 'code' }}>The code your blocks make</button><button type="button" aria-pressed={under.value === 'serial'} onClick={() => { under.value = 'serial' }}>Serial monitor</button></div>
      <section class="bb-code" aria-labelledby="bb-code-name"><div class="code-bar"><h2 id="bb-code-name">The code your blocks make</h2></div><div class="code-box" data-guide="code" ref={text} /></section>
      <SerialArea volts={volts} />
    </div>
  </>
}
