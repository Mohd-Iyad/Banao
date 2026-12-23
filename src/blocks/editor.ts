// Ties Blockly to the project. What the student builds goes into the store as one change with its code; what comes from the store (undo, another file) goes into Blockly.
import * as Blockly from 'blockly/core'
import { computed, effect, signal, untracked } from '@preact/signals'
import { canRedo, edit, project, readOnly } from '../app/store'
import { boardType } from '../parts/boards'
import { readBlocks, type Workspace } from './clean'
import { type Made, generate } from './generate'
import { board, inject } from './look'
import { entering, showCode } from './side'
import { mark, standing } from './standing'
import { blink, emptyBlocks } from './starter'

const HATS = ['start', 'forever']
/** Room between the edge and the first blocks, in pixels */
const MARGIN = 16
const wanted = computed(() => project.value.blocks), boardNow = computed(() => boardType(project.value))

/** The place that deletes what is dropped on it */
class Bin extends Blockly.DeleteArea {
  override id = 'bin'
  constructor(private el: HTMLElement) { super() }
  override getClientRect() { const r = this.el.getBoundingClientRect(), more = 12; return new Blockly.utils.Rect(r.top - more, r.bottom + more, r.left - more, r.right + more) }
  protected override updateWouldDelete_(yes: boolean) { super.updateWouldDelete_(yes); this.el.classList.toggle('open', yes) }
  override onDragExit() { this.el.classList.remove('open') }
}

export function createBlocks(host: HTMLElement, bin: HTMLElement) {
  const ws = inject(host, readOnly.peek() !== null)
  /** The code of the blocks, and which block wrote which line */
  const made = signal<Made | null>(null)
  /** The block that was clicked */
  const picked = signal<string | null>(null)
  /** Nothing has been built yet */
  const empty = signal(false)
  /** The saved blocks cannot be read */
  const broken = signal(false)
  /** The blocks as they are in the project. `gesture` goes up with every click, so that what follows from one click is one step for undo. */
  let last: string | undefined, gesture = 0, touched = false, waiting = false, closed = false

  /** Puts blocks and their code into the project */
  function write(saved: Workspace, key = '') {
    const m = generate(saved, board()), text = JSON.stringify({ ...saved, made: mark(m.code) })
    edit(p => p.blocks === text && p.code[0]?.text === m.code ? p : { ...p, blocks: text, code: [{ name: p.code[0]?.name ?? 'sketch.ino', text: m.code }, ...p.code.slice(1)] }, key)
    return { made: m, text }
  }
  function looks() {
    const all = ws.getAllBlocks(false)
    for (const b of all) b.getSvgRoot().classList.toggle('bb-loose', !b.getParent() && !HATS.includes(b.type))
    empty.value = all.length <= 2 && all.every(b => HATS.includes(b.type))
  }
  /** The blocks under one hat must not grow over the other hat: the lower one moves down */
  function room() {
    const [a, b] = ws.getTopBlocks(false).filter(t => HATS.includes(t.type)).map(hat => ({ hat, box: hat.getBoundingRectangle() })).sort((p, q) => p.box.top - q.box.top)
    if (a && b && a.box.intersects(b.box)) b.hat.moveBy(0, a.box.bottom + 28 - b.box.top)
  }
  function commit() {
    waiting = false
    if (closed || broken.peek() || !touched || ws.isDragging()) return
    room()
    const saved = Blockly.serialization.workspaces.save(ws) as unknown as Workspace, before = last
    const m = generate(saved, board()); last = JSON.stringify({ ...saved, made: mark(m.code) })
    if (last !== before) { write(saved, `blocks${gesture}`); if (project.peek().blocks !== last) return load() }
    made.value = m; looks()
  }

  function load() {
    const text = last = project.peek().blocks, saved = text === undefined ? emptyBlocks() : readBlocks(text), focused = host.contains(document.activeElement), chosen = picked.peek()
    ws.cancelCurrentGesture(); Blockly.hideChaff(); touched = false
    if (saved) {
      const { scrollX, scrollY } = ws, first = made.peek() === null
      Blockly.Events.disable()
      try { Blockly.serialization.workspaces.load(saved as unknown as Record<string, unknown>, ws, { recordUndo: false }); broken.value = false } catch { broken.value = true } finally { Blockly.Events.enable() }
      const all = ws.getBlocksBoundingBox(); if (first) ws.scroll(MARGIN - all.left * ws.scale, MARGIN - all.top * ws.scale); else ws.scroll(scrollX, scrollY)
    } else broken.value = true
    if (broken.peek() || !saved) { made.value = null; return }
    made.value = generate(saved, board()); looks(); ws.refreshToolboxSelection()
    const again = chosen ? ws.getBlockById(chosen) : null
    if (again) Blockly.common.setSelected(again); else picked.value = null
    if (focused && !host.contains(document.activeElement)) Blockly.getFocusManager().focusTree(ws)
  }
  /** Writes the code again if it is not what these blocks make now: another board, or a newer Banao. Never while something could be redone, because a change would take that away. */
  function refresh() {
    if (broken.peek() || canRedo.peek() || last === undefined) return
    const saved = readBlocks(last); if (saved && generate(saved, board()).code !== project.peek().code[0]?.text) write(saved)
  }

  ws.addChangeListener(e => {
    if (e.type === Blockly.Events.SELECTED) { const id = (e as Blockly.Events.Selected).newElementId ?? null; if (id || document.activeElement?.closest('.code-panel')) picked.value = id; return }
    if (e.type === Blockly.Events.BLOCK_DRAG) bin.classList.remove('open')
    if (e.type === Blockly.Events.BLOCK_DRAG ? (e as Blockly.Events.BlockDrag).isStart : e.isUiEvent && e.type !== Blockly.Events.BLOCK_FIELD_INTERMEDIATE_CHANGE) return
    if (!waiting) { waiting = true; queueMicrotask(commit) }
  })
  const down = () => { gesture++; touched = true }, key = (e: KeyboardEvent) => { touched = true; if (!(e.target instanceof HTMLInputElement)) gesture++ }
  document.addEventListener('pointerdown', down, true); document.addEventListener('keydown', key, true)
  ws.getComponentManager().addComponent({ component: new Bin(bin), weight: 1, capabilities: [Blockly.ComponentManager.Capability.DELETE_AREA, Blockly.ComponentManager.Capability.DRAG_TARGET] })
  const size = new ResizeObserver(() => { if (host.offsetWidth && host.offsetHeight) Blockly.svgResize(ws) }); size.observe(host)

  // How the blocks open: see `entering`
  const how = entering.peek(), old = how === 'fresh' ? emptyBlocks() : how === 'restore' ? readBlocks(project.peek().blocks ?? '') : null
  if (how === 'restore' && !old) broken.value = true
  else { if (old) write(old); entering.value = null; if (standing(project.peek()) !== 'ready') showCode() }
  const stops = [
    effect(() => { const text = wanted.value; untracked(() => { if (!entering.peek() && (made.peek() === null || text !== last)) load() }) }),
    effect(() => { void boardNow.value; untracked(() => { refresh(); ws.refreshToolboxSelection() }) }),
  ]

  const mark_ = (name: string, ids: string[]) => { for (const b of ws.getAllBlocks(false)) b.getSvgRoot().classList.toggle(name, ids.includes(b.id)) }
  let chosen: string | null = null
  return {
    made, picked, empty, broken,
    zoom(by: number) { ws.zoomCenter(by) },
    /** Before a button takes the focus, and with it the choice */
    remember() { chosen = picked.peek() },
    /** Deletes the block that was clicked last. False if there is none. */
    remove(): boolean { const b = chosen ? ws.getBlockById(chosen) : null; if (!b || !b.isDeletable() || b.isShadow()) return false; b.checkAndDelete(); return true },
    /** The blocks that made a line with a problem, or that run now */
    bad: (ids: string[]) => mark_('bb-bad', ids), now: (ids: string[]) => mark_('bb-now', ids),
    startWith(what: 'blink' | 'fresh') { entering.value = null; broken.value = false; write(what === 'blink' ? blink(board()) : emptyBlocks()); if (broken.peek() || made.peek() === null || last !== project.peek().blocks) load() },
    destroy() {
      if (waiting || ws.isDragging()) { ws.cancelCurrentGesture(); commit() }
      closed = true; stops.forEach(s => s()); size.disconnect(); document.removeEventListener('pointerdown', down, true); document.removeEventListener('keydown', key, true)
      Blockly.hideChaff(); ws.dispose()
    },
  }
}
export type Blocks = ReturnType<typeof createBlocks>
