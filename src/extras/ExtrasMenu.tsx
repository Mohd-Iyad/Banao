// The Extras button on the workbench: examples, hide a fault, build it for real
import { useEffect, useRef, useState } from 'preact/hooks'
import { goReal } from '../app/place'
import { project, readOnly } from '../app/store'
import { Examples } from './Examples.tsx'
import { GoalBar, GoalDialog } from './Goal'
import { HideDialog, HuntBar } from './HideFault.tsx'
import { hunt, watchHunt } from './hunt'
import { panel } from './panel'
import { UploadDialog } from './UploadDialog'
import '../save/save.css'
import './extras.css'

export function ExtrasMenu() {
  const [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null), menu = useRef<HTMLDivElement>(null), close = () => { panel.value = null }
  useEffect(watchHunt, [])
  useEffect(() => {
    if (!open) return; menu.current!.querySelector<HTMLElement>('[role=menuitem]')!.focus()
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', away, true); return () => document.removeEventListener('pointerdown', away, true)
  }, [open])
  if (hunt.value) return <HuntBar />

  const keys = (e: KeyboardEvent) => {
    const all = [...menu.current!.querySelectorAll<HTMLElement>('[role=menuitem]')], i = all.indexOf(document.activeElement as HTMLElement), n = all.length
    if (e.key === 'Tab') return setOpen(false)
    const to = e.key === 'ArrowDown' ? (i + 1) % n : e.key === 'ArrowUp' ? (i + n - 1) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1; if (to < 0 && e.key !== 'Escape') return
    e.preventDefault(); e.stopPropagation(); if (to >= 0) all[to].focus(); else { setOpen(false); button.current!.focus() }
  }
  const item = (name: string, about: string, act: () => void) => <button type="button" role="menuitem" tabIndex={-1} onClick={() => { button.current!.focus(); setOpen(false); act() }}><b>{name}</b><small>{about}</small></button>
  return <div class="ex-menu" ref={box}>
    <button type="button" class="btn" ref={button} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)} onKeyDown={e => { if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true) } }}>Extras <svg width="10" height="6" viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" stroke-width="2" /></svg></button>
    {open && <div class="save-pop" role="menu" aria-label="Extras" ref={menu} onKeyDown={keys}>
      {item('Browse examples', 'Finished circuits to open and change', () => { panel.value = 'examples' })}
      {readOnly.value === null && item('Hide a fault', 'A small mistake for a friend to find', () => { panel.value = 'hide' })}
      {readOnly.value === null && !!project.value.parts.length && item(project.value.meta.goal ? 'Change the goal' : 'Write a goal', 'A task for others, saved in the file', () => { panel.value = 'goal' })}
      {!!project.value.parts.length && item('Build it for real', 'A page to print: parts, wires and code', goReal)}
      {item('Put it on a real board', 'Over the USB cable, for Uno and Nano', () => { panel.value = 'upload' })}
    </div>}
    {panel.value === 'examples' && <Examples close={close} from={button.current} />}
    {panel.value === 'hide' && <HideDialog close={close} />}
    {panel.value === 'goal' && <GoalDialog close={close} />}
    {panel.value === 'upload' && <UploadDialog close={close} />}
    <GoalBar />
  </div>
}
