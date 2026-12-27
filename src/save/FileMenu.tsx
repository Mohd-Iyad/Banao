import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { edit, lang, project, saved } from '../app/store'
import { dropping, fileNotes, newProject, openFile } from './actions'
import { Dialog } from './Dialog'
import Export from './Export'
import MyProjects from './MyProjects'
import Prepare from './Prepare'
import Share from './Share'
import { copyToChange, readOnly, refusedChange, saveProblem } from './store'
import './index'
import './save.css'

const STATUS = { new: 'Work saved in this browser', saving: 'Saving...', saved: 'Your work is saved here', failed: 'Your work is not being saved' }
/** What people should know about the file that is open. It stays until they close it. */
function FileCard({ hidden, hide }: { hidden: boolean; hide: () => void }) {
  const notes = fileNotes.value, locked = readOnly.value !== null, bad = saved.value === 'failed' ? saveProblem.value : ''
  if ((!notes.length && !locked && !bad) || hidden) return null
  return (
    <div class={`save-card${bad ? ' bad' : ''}`} role="status">
      {bad && <p><b>Your work is not being saved.</b> {bad}</p>}
      {locked && <><p><b>This file was made with a newer Banao.</b> You can look at it and run it. To change it, make a copy. Some new things may be lost in the copy.</p>
        <button type="button" class="save-btn small main" onClick={copyToChange}>Make a copy</button></>}
      {!!notes.length && <><b>About this file</b><ul>{notes.slice(0, 6).map(n => <li>{n}</li>)}{notes.length > 6 && <li>And {notes.length - 6} more like these.</li>}</ul></>}
      <button type="button" class="save-btn small" onClick={() => { fileNotes.value = []; hide() }}>Close</button>
    </div>
  )
}

function Rename({ close }: { close: () => void }) {
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => { input.current!.focus(); input.current!.select() }, [])
  return (
    <Dialog title="Rename this project" close={close}>
      <form class="save-rename" onSubmit={e => { e.preventDefault(); const title = input.current!.value.trim(); if (title && title !== project.value.meta.title) edit(p => ({ ...p, meta: { ...p.meta, title } })); close() }}>
        <input ref={input} aria-label="Project name" defaultValue={project.value.meta.title} maxLength={120} /><button class="save-btn main">Save name</button>
      </form>
    </Dialog>
  )
}

type Panel = 'share' | 'projects' | 'rename' | 'prepare' | 'export' | 'sketch'
export default function FileMenu() {
  const [open, setOpen] = useState(false), [panel, setPanel] = useState<Panel | null>(null), [hidden, setHidden] = useState(false)
  const button = useRef<HTMLButtonElement>(null), exporter = useRef<HTMLButtonElement>(null), sharer = useRef<HTMLButtonElement>(null), /** Where the message about the saved file goes */ from = useRef<Element | null>(null), menu = useRef<HTMLDivElement>(null), box = useRef<HTMLDivElement>(null)
  useEffect(() => setHidden(false), [readOnly.value, refusedChange.value, fileNotes.value, saveProblem.value])
  // Before the next paint, so a quick second key press already lands in the menu
  useLayoutEffect(() => {
    if (!open) return
    menu.current!.querySelector<HTMLElement>('[role=menuitem]')!.focus()
    const away = (e: PointerEvent) => { if (!box.current!.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', away, true); return () => document.removeEventListener('pointerdown', away, true)
  }, [open])

  const keys = (e: KeyboardEvent) => {
    const all = [...menu.current!.querySelectorAll<HTMLElement>('[role=menuitem]')], i = all.indexOf(document.activeElement as HTMLElement), n = all.length
    if (e.key === 'Tab') return setOpen(false)
    const to = e.key === 'ArrowDown' ? (i + 1) % n : e.key === 'ArrowUp' ? (i + n - 1) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1
    if (to < 0 && e.key !== 'Escape') return
    e.preventDefault(); e.stopPropagation()
    if (to >= 0) all[to].focus(); else { setOpen(false); button.current!.focus() }
  }
  /** The focus goes back to the button first, so a panel gives it back there when it closes */
  const item = (name: string, about: string, act: () => void) => <button type="button" role="menuitem" tabIndex={-1} onClick={() => { button.current!.focus(); setOpen(false); act() }}><b>{name}</b><small>{about}</small></button>
  const at = () => button.current!, close = () => setPanel(null)
  return (
    <div class="save-menu" ref={box}>
      <button type="button" ref={button} class="save-btn" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)} onKeyDown={e => { if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true) } }}>File <svg width="10" height="6" viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4" /></svg></button>
      <button type="button" class="save-btn" ref={sharer} aria-haspopup="dialog" onClick={() => setPanel('share')}>Share</button>
      <button type="button" class="save-btn" ref={exporter} aria-haspopup="dialog" onClick={() => { from.current = exporter.current!; setPanel('export') }}>Export</button>
      {open && (
        <div class="save-pop" role="menu" aria-label="File" ref={menu} onKeyDown={keys}>
          {item('New project', 'Start with an empty table', () => void newProject(at()))}
          {item('Open a file', 'A .banao file from this computer', () => openFile(at()))}
          {item('My projects', STATUS[saved.value], () => setPanel('projects'))}
          {item('Rename this project', project.value.meta.title || 'Untitled project', () => setPanel('rename'))}
          <hr />
          {item('Share with a link', 'Others get their own copy', () => setPanel('share'))}
          {item('Export project', `As Banao, PDF, Word or ${lang.value === 'python' ? 'Python' : 'Arduino'} code`, () => { from.current = at(); setPanel('export') })}
          {item(`Save the code as .${lang.value === 'python' ? 'py' : 'ino'}`, 'For a real board', () => { from.current = at(); setPanel('sketch') })}
          <hr />
          {item('Prepare for workshop', 'Make Banao work without internet', () => setPanel('prepare'))}
        </div>
      )}
      <FileCard hidden={hidden || open} hide={() => setHidden(true)} />
      {panel === 'projects' && <MyProjects close={close} from={at()} />}
      {panel === 'rename' && <Rename close={close} />}
      {(panel === 'export' || panel === 'sketch') && <Export first={panel === 'sketch' ? 'ino' : 'banao'} from={from.current!} close={close} />}
      {panel === 'share' && <Share close={close} save={() => { from.current = exporter.current!; setPanel('export') }} />}
      {panel === 'prepare' && <Prepare close={close} />}
      {dropping.value && <div class="save-drop" aria-hidden="true"><b>Drop the file to open it</b></div>}
    </div>
  )
}
