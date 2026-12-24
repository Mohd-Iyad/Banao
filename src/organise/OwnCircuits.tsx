// The teacher's own circuits on the planning page: add one from My projects or from a file, say what to do with it, change it, take it away
import { useEffect, useRef, useState } from 'preact/hooks'
import { LIMITS } from '../model/types'
import { TOO_BIG } from '../save/file'
import type { Card } from '../save/db'
import { Dialog } from '../save/Dialog'
import { Drawing } from '../save/MyProjects'
import { listProjects, readSaved } from '../save/store'
import { ago } from '../save/words'
import { ownLesson, readyForClass } from '../lessons/own'
import { fromFile } from '../save/file'
import { MOST_OWN, MOST_SAY, newOwnId, type OwnCircuit } from '../share/own'
import { minutes } from './plan'

const wiresOf = (c: OwnCircuit) => { const r = fromFile(c.file ?? ''); return r.ok ? r.project.wires.length : 0 }
const count = (n: number) => n === 1 ? '1 wire' : `${n} wires`

export function OwnCircuits({ own, ids, change }: { own: OwnCircuit[]; ids: string[]; /** The new circuits, and the ids of those that are ticked */ change: (own: OwnCircuit[], ticked: string[]) => void }) {
  const [open, setOpen] = useState<OwnCircuit | 'new' | null>(null), [gone, setGone] = useState<{ c: OwnCircuit; at: number; on: boolean } | null>(null)
  const ticked = own.filter(c => ids.includes(c.id)).map(c => c.id), full = own.length >= MOST_OWN
  const put = (c: OwnCircuit) => { const is = own.some(x => x.id === c.id); setOpen(null); setGone(null); change(is ? own.map(x => x.id === c.id ? c : x) : [...own, c], is ? ticked : [...ticked, c.id]) }
  return <fieldset class="org-own"><legend>Your own circuits</legend>
    <p>Built something on the workbench? Give it to your class. Your circuits come after the lessons you choose.</p>
    {own.map((c, i) => <div class="org-row" key={c.id}><label><input type="checkbox" checked={ids.includes(c.id)} onChange={e => change(own, e.currentTarget.checked ? [...ticked, c.id] : ticked.filter(x => x !== c.id))} />
      <span><b>{c.title}</b><small>{c.build ? 'Students make the wires, then run it' : 'Students get it ready to run'}{c.say ? ', and do your task' : ''}</small></span><em>{minutes(ownLesson(c) ?? { steps: [] })} min</em></label>
      <span class="org-own-do"><button type="button" class="link" aria-label={`Change ${c.title}`} onClick={() => setOpen(c)}>Change</button><button type="button" class="link" aria-label={`Remove ${c.title}`} onClick={() => { setGone({ c, at: i, on: ids.includes(c.id) }); change(own.filter(x => x !== c), ticked.filter(x => x !== c.id)) }}>Remove</button></span></div>)}
    {gone && <p role="status">Removed <b>{gone.c.title}</b>. <button type="button" class="link" onClick={() => { change([...own.slice(0, gone.at), gone.c, ...own.slice(gone.at)], gone.on ? [...ticked, gone.c.id] : ticked); setGone(null) }}>Undo</button></p>}
    {full ? <p>That is the most for one class: {MOST_OWN} circuits.</p> : <button type="button" class="btn" onClick={() => setOpen('new')}>{own.length ? 'Add another circuit' : 'Add your own circuit'}</button>}
    {open && <OwnDialog first={open === 'new' ? null : open} close={() => setOpen(null)} done={put} />}
  </fieldset>
}

function OwnDialog({ first, close, done }: { first: OwnCircuit | null; close: () => void; done: (c: OwnCircuit) => void }) {
  const [got, setGot] = useState(first && { file: first.file ?? '', shows: first.shows, wires: wiresOf(first) }), [title, setTitle] = useState(first?.title ?? ''), [say, setSay] = useState(first?.say ?? ''), [build, setBuild] = useState(!!first?.build), [no, setNo] = useState('')
  const [cards, setCards] = useState<Card[] | null>(null), file = useRef<HTMLInputElement>(null), name = useRef<HTMLInputElement>(null)
  useEffect(() => { if (!first) listProjects().then(setCards, () => setCards([])) }, [])
  useEffect(() => { if (got) name.current?.focus() }, [!!got])
  const take = (text: string | null, called: string) => {
    if (text === null) return setNo('This project could not be read. Try another one.')
    const r = readyForClass(text); if (!r.ok) return setNo(r.why)
    setNo(''); setGot(r); setTitle((r.title || called).slice(0, 60)); setBuild(false)
  }
  const pick = async (f?: File) => { if (!f) return; if (f.size > LIMITS.bytes) return setNo(TOO_BIG); take(await f.text().catch(() => null), f.name.replace(/\.(banao|json)$/i, '')) }
  const save = (e: Event) => { e.preventDefault(); if (!got) return; if (!title.trim()) { setNo('Type a name for this circuit.'); return name.current?.focus() } done({ id: first?.id ?? newOwnId(), title: title.trim(), say: say.trim(), ...(build && got.wires && { build: true as const }), shows: got.shows, file: got.file }) }
  return <Dialog title={first ? 'Change your circuit' : 'Add your own circuit'} close={close} wide>
    {no && <p class="save-bad" role="alert">{no}</p>}
    {!got ? <><p class="save-lead">Choose one of your projects. Your students get a copy: whatever they do, your own stays as it is.</p>
      {!cards ? <p class="save-none">Looking...</p> : !cards.length ? <p class="save-none">No saved projects on this computer yet. Open the Workbench, build your circuit, then come back here.</p>
        : <ul class="save-list">{cards.map(c => <li key={c.id} data-id={c.id}><Drawing picture={c.picture} /><div class="save-info"><b class="save-name">{c.name || 'Untitled project'}</b><span>Changed {ago(c.changed)}</span>
          <div class="save-row"><button type="button" class="save-btn small main" aria-label={`Choose ${c.name || 'Untitled project'}`} onClick={async () => take(await readSaved(c.id), c.name)}>Choose this one</button></div></div></li>)}</ul>}
      <div class="save-foot"><span>Is it on another computer? Export it there as a Banao file, then choose the file here.</span><button type="button" class="save-btn" onClick={() => file.current!.click()}>Choose a file</button></div>
      <input ref={file} type="file" accept=".banao,.json" hidden onChange={e => { void pick(e.currentTarget.files?.[0]); e.currentTarget.value = '' }} /></>
      : <form class="own-form" onSubmit={save} noValidate>
        <label class="org-field"><b>Name</b><input ref={name} value={title} maxLength={60} placeholder="For example: Traffic light" onInput={e => { setTitle(e.currentTarget.value); setNo('') }} /></label>
        <label class="own-tick"><input type="checkbox" checked={build && got.wires > 0} disabled={!got.wires} onChange={e => setBuild(e.currentTarget.checked)} /><span><b>Students make the wires themselves</b>
          <small>{!got.wires ? 'This circuit has no wires, so there is nothing to connect.' : build ? `They connect ${count(got.wires)}, one after the other. Banao shows where each one goes. The parts are already in their places.` : 'Off: they get your circuit complete, and only have to run it.'}</small></span></label>
        <label class="org-field"><b>What should they do then? <i>You can leave this empty.</i></b><textarea rows={4} value={say} maxLength={MOST_SAY} placeholder="For example: Make the green light stay on for 5 seconds. Then explain to your neighbour which line you changed." onInput={e => setSay(e.currentTarget.value)} /></label>
        <p class="own-note">Banao cannot check this task. Students click <b>I have done this</b> when they are ready, so walk around and have a look.</p>
        <div class="own-do">{!first && <button type="button" class="save-btn" onClick={() => { setGot(null); setNo('') }}>Choose another circuit</button>}<button class="save-btn main">{first ? 'Save' : 'Add to my plan'}</button></div>
      </form>}
  </Dialog>
}
