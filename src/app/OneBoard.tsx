// Asks which board stays: when a second one is picked from the parts, and also when it came another way, pasted or in a file
import { useLayoutEffect, useRef } from 'preact/hooks'
import { boardsOf, changeBoard, keepBoard } from '../editor/oneBoard'
import { wanted } from '../editor/state'
import { PARTS } from '../parts'
import { PartPic } from './PartPic'
import { edit, project, readOnly, run, selected } from './store'

type Way = { type: string; lost: number; go: () => void }
export function OneBoard() {
  const p = project.value, all = boardsOf(p), type = wanted.value; if (readOnly.value || run.value !== 'stopped' || !all.length || all.length < 2 && !type) return null
  const put = (project: typeof p) => { selected.value = []; edit(() => project) }
  if (all.length < 2) {
    const stay: Way = { type: all[0].type, lost: 0, go: () => {} }, made = type === all[0].type ? null : changeBoard(p, type!)
    return <Ask key={type!} ways={made ? [stay, { type: type!, lost: made.lost, go: () => put(made.project) }] : [stay]} />
  }
  const kinds = all.filter((b, i) => all.findIndex(x => x.type === b.type) === i)
  return <Ask key={all.map(b => b.id).join()} ways={kinds.map(b => { const k = keepBoard(p, b.id); return { type: b.type, lost: k.lost, go: () => put(k.project) } })} />
}
function Ask({ ways }: { ways: Way[] }) {
  const box = useRef<HTMLDialogElement>(null), two = ways.length > 1, take = (w: Way) => { wanted.value = null; w.go() }
  useLayoutEffect(() => { const d = box.current!; d.showModal(); return () => d.close() }, [])
  return <dialog ref={box} class="oneboard" aria-labelledby="oneboard-name" onCancel={e => { e.preventDefault(); take(ways[0]) }}>
    <h2 id="oneboard-name">{two ? 'Which board do you want to use?' : 'Your circuit already has a board'}</h2>
    <p>A circuit has one board, and your code runs on it.{two && ' Choose it before you write the code.'}</p>
    <div class="oneboard-pick">{ways.map((w, i) => <button type="button" key={w.type} onClick={() => take(w)}>
      <span aria-hidden="true"><PartPic type={w.type} /></span><b>{i ? 'Change to' : 'Keep'} the {PARTS[w.type].name}</b>
      {w.lost > 0 && <small>{w.lost === 1 ? 'One wire of the other board is taken away' : `${w.lost} wires of the other board are taken away`}</small>}</button>)}</div>
    {two && <p class="oneboard-fine">Changed your mind later? Click Undo, or pick the other board again.</p>}
  </dialog>
}
