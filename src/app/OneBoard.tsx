// A second board from the parts: does it come beside the first one, or in its place? And when there are too many boards, pasted or in a file: which one stays?
import { useLayoutEffect, useRef } from 'preact/hooks'
import { boardsOf, changeBoard, keepBoard, together } from '../editor/oneBoard'
import { pickUp, wanted } from '../editor/state'
import { PARTS } from '../parts'
import { PartPic } from './PartPic'
import { edit, mode, project, readOnly, run, selected } from './store'

type Way = { type: string; does: 'Keep' | 'Change to' | 'Add'; lost: number; go: () => void }
export function OneBoard() {
  const p = project.value, all = boardsOf(p), want = wanted.value, type = want?.type, bench = mode.value === 'advanced', fits = together(all.map(b => b.type), bench)
  if (readOnly.value || run.value !== 'stopped' || !all.length || fits && !want) return null
  const put = (project: typeof p) => { selected.value = []; edit(() => project) }
  if (fits && want) {
    const stay: Way = { type: all[0].type, does: 'Keep', lost: 0, go: () => {} }, made = all.length > 1 || type === all[0].type ? null : changeBoard(p, want.type), ways = [stay]
    if (together([...all.map(b => b.type), want.type], bench)) ways.push({ type: want.type, does: 'Add', lost: 0, go: () => { pickUp(want.type, want.at, { ...want.more, held: false }, true) } })
    if (made) ways.push({ type: want.type, does: 'Change to', lost: made.lost, go: () => put(made.project) })
    return <Ask key={want.type} ways={ways} full={all.length > 1} />
  }
  const kinds = all.filter((b, i) => all.findIndex(x => x.type === b.type) === i)
  return <Ask key={all.map(b => b.id).join()} ways={kinds.map(b => { const k = keepBoard(p, b.id); return { type: b.type, does: 'Keep', lost: k.lost, go: () => put(k.project) } })} />
}
function Ask({ ways, full = false }: { ways: Way[]; full?: boolean }) {
  const box = useRef<HTMLDialogElement>(null), two = ways.length > 1, add = ways.some(w => w.does === 'Add'), take = (w: Way) => { wanted.value = null; w.go() }
  useLayoutEffect(() => { const d = box.current!; d.showModal(); return () => d.close() }, [])
  return <dialog ref={box} class="oneboard" aria-labelledby="oneboard-name" onCancel={e => { e.preventDefault(); take(ways[0]) }}>
    <h2 id="oneboard-name">{add ? 'Do you want two boards?' : two ? 'Which board do you want to use?' : full ? 'Your circuit already has two boards' : 'Your circuit already has a board'}</h2>
    <p>{add ? 'Each board runs its own code. To let them talk, join their GND pins and connect a wire between them.' : full ? 'That is the most a circuit can have. Take one away first.' : <>A circuit has one board, and your code runs on it.{two && ' Choose it before you write the code.'}</>}</p>
    <div class="oneboard-pick">{ways.map(w => <button type="button" key={w.does + w.type} onClick={() => take(w)}>
      <span aria-hidden="true"><PartPic type={w.type} /></span><b>{w.does} {add && w.does === 'Keep' ? 'only ' : ''}the {PARTS[w.type].name}{w.does === 'Add' && ' as a second board'}</b>
      {w.lost > 0 && <small>{w.lost === 1 ? 'One wire of the other board is taken away' : `${w.lost} wires of the other board are taken away`}</small>}</button>)}</div>
    {two && !add && <p class="oneboard-fine">Changed your mind later? Click Undo, or pick the other board again.</p>}
  </dialog>
}
