import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { project } from '../app/store'
import { fileNotes, tell } from './actions'
import type { Card, Picture, Removed, Version } from './db'
import { Dialog } from './Dialog'
import { clearAll, current, deleteProject, goBackTo, listProjects, listVersions, openSaved, renameProject, undoDelete, type Opened } from './store'
import { ago, clock } from './words'

export function Drawing({ picture }: { picture?: Picture }) {
  // A damaged record must not close the way to the other projects
  const { parts, wires } = Array.isArray(picture?.parts) && Array.isArray(picture.wires) ? picture : { parts: [], wires: [] }, all = [...parts, ...wires].flatMap(x => x.at); if (!all.length) return <div class="save-pic empty">Empty</div>
  const xs = all.map(p => p[0]), ys = all.map(p => p[1]), x = Math.min(...xs) - 2, y = Math.min(...ys) - 2, w = Math.max(...xs) - x + 2, h = Math.max(...ys) - y + 2
  const line = (at: [number, number][]) => at.map(p => p.join()).join(' ')
  return (
    <svg class="save-pic" viewBox={`${x} ${y} ${w} ${h}`} aria-hidden="true">
      {parts.map(p => <polygon points={line(p.at)} data-group={p.group} />)}
      {wires.map(p => <polyline points={line(p.at)} style={{ stroke: `var(--w-${p.color})` }} />)}
    </svg>
  )
}

function Rename({ name, done }: { name: string; done: (name: string | null) => void }) {
  const input = useRef<HTMLInputElement>(null)
  useLayoutEffect(() => { input.current!.select() }, [])
  return (
    <form class="save-rename" onSubmit={e => { e.preventDefault(); const v = input.current!.value.trim(); done(v && v !== name ? v : null) }}
      onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(null) } }}>
      <input ref={input} aria-label="Project name" defaultValue={name} maxLength={120} />
      <button class="save-btn main">Save name</button><button type="button" class="save-btn" onClick={() => done(null)}>Cancel</button>
    </form>
  )
}

function Older({ id, open }: { id: string; open: (n: number) => void }) {
  const [list, setList] = useState<Version[] | null>(null)
  useEffect(() => { listVersions(id).then(v => setList(v.slice(1)), () => setList([])) }, [id])
  if (!list) return <p class="save-older">Looking...</p>
  if (!list.length) return <p class="save-older">There are no older versions yet. Banao keeps one every few minutes while you work.</p>
  return <ul class="save-older">{list.map(v => <li key={v.n}><span>{ago(v.time)}, {clock(v.time)}</span><button type="button" class="save-btn small" onClick={() => open(v.n)}>Open this version</button></li>)}</ul>
}

type Row = Card & { gone?: Removed }

export default function MyProjects({ close, from }: { close: () => void; from: Element }) {
  const [rows, setRows] = useState<Row[] | null>(null), [busy, setBusy] = useState<{ id: string; what: 'rename' | 'older' } | null>(null)
  const [asking, setAsking] = useState(false), [problem, setProblem] = useState(''), list = useRef<HTMLUListElement>(null)
  const cannot = () => setProblem('This browser is not letting Banao read saved projects. Export your work to keep it.')
  const load = () => listProjects().then(setRows, () => { setRows([]); cannot() })
  useEffect(() => { void load() }, [])
  const focusRow = (id: string, on: string) => requestAnimationFrame(() => list.current?.querySelector<HTMLElement>(`[data-id="${id}"] ${on}`)?.focus())

  const finish = (r: Opened, name: string) => {
    if (!r.ok) return setProblem(r.why)
    fileNotes.value = r.notes; close(); tell(`Opened ${name}.`, from)
  }
  const open = async (c: Card) => { if (c.id === current.value) return close(); finish(await openSaved(c.id), c.name) }
  const older = async (c: Card, n: number) => { try { finish(await goBackTo(c.id, n), c.name) } catch { cannot() } }
  const remove = async (c: Card) => {
    try { const gone = await deleteProject(c.id); setRows(all => all!.map(x => x.id === c.id && gone ? { ...x, gone } : x)); setBusy(null); focusRow(c.id, '.save-undo') } catch { cannot() }
  }
  const putBack = async (c: Row) => { try { await undoDelete(c.gone!); await load(); focusRow(c.id, '.save-open') } catch { cannot() } }
  const rename = async (c: Card, name: string | null) => {
    setBusy(null); if (name) try { await renameProject(c.id, name); await load() } catch { cannot() }
    focusRow(c.id, '.save-name-btn')
  }
  const clear = async () => { try { await clearAll(); setRows([]); setAsking(false); requestAnimationFrame(() => document.querySelector<HTMLElement>('.save-dialog .save-head button')?.focus()) } catch { cannot() } }

  const left = rows?.filter(r => !r.gone).length ?? 0
  return (
    <Dialog title="My projects" close={close} wide>
      <p class="save-lead">Saved in this browser, on this computer only. Other people who use this computer can see them.</p>
      {problem && <p class="save-bad" role="alert">{problem}</p>}
      {!rows ? <p class="save-none">Looking...</p> : !rows.length ? <p class="save-none">No saved projects yet. Your work is saved here by itself, a second after you change something.</p> : (
        <ul class="save-list" ref={list}>
          {rows.map(c => c.gone ? (
            <li key={c.id} data-id={c.id} class="gone"><span role="status">Deleted <b>{c.name || 'Untitled project'}</b>.</span><button type="button" class="save-btn save-undo" onClick={() => putBack(c)}>Undo</button></li>
          ) : (
            <li key={c.id} data-id={c.id}>
              <Drawing picture={c.picture} />
              <div class="save-info">
                {busy?.id === c.id && busy.what === 'rename' ? <Rename name={c.id === current.value ? project.value.meta.title : c.name} done={n => rename(c, n)} /> : <b class="save-name">{c.name || 'Untitled project'}</b>}
                <span>{c.id === current.value ? 'On your screen now. ' : ''}Changed {ago(c.changed)}{c.copy ? '. A copy, because it was open in two tabs' : ''}</span>
                <div class="save-row">
                  <button type="button" class="save-btn small main save-open" aria-label={`Open ${c.name}`} onClick={() => open(c)}>Open</button>
                  <button type="button" class="save-btn small save-name-btn" aria-label={`Rename ${c.name}`} onClick={() => setBusy({ id: c.id, what: 'rename' })}>Rename</button>
                  <button type="button" class="save-btn small" aria-label={`Delete ${c.name}`} onClick={() => remove(c)}>Delete</button>
                  <button type="button" class="save-btn small" aria-expanded={busy?.id === c.id && busy.what === 'older'} aria-label={`Older versions of ${c.name}`}
                    onClick={() => setBusy(busy?.id === c.id && busy.what === 'older' ? null : { id: c.id, what: 'older' })}>Older versions</button>
                </div>
                {busy?.id === c.id && busy.what === 'older' && <Older id={c.id} open={n => older(c, n)} />}
              </div>
            </li>
          ))}
        </ul>
      )}
      {!!left && (
        <div class="save-foot">
          {asking ? <><b>Delete {left === 1 ? 'this project' : `all ${left} projects`} from this computer? You cannot undo this.</b>
            <button type="button" class="save-btn" ref={b => b?.focus()} onClick={() => setAsking(false)}>{left === 1 ? 'Keep it' : 'Keep them'}</button><button type="button" class="save-btn danger" onClick={clear}>{left === 1 ? 'Delete it' : 'Delete all'}</button></>
            : <><span>Leaving this computer? Export what you want to keep, then clear the list.</span><button type="button" class="save-btn" onClick={() => setAsking(true)}>Clear all</button></>}
        </div>
      )}
    </Dialog>
  )
}
