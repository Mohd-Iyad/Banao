import { useRef } from 'preact/hooks'
import { lesson, place, plan, strict } from '../lessons/state'
import { stepBack, stepForward } from './actions'
import { seat } from '../live/student'
import { Back } from './Back'
import { Logo } from './Logo'
import { Piece } from './pieces'
import { goHome, goPlace } from './place'
import { SiteNav } from './SiteNav'
import { canRedo, canUndo, edit, project, saved, screen } from './store'

const SAVED = { saved: 'Saved in this browser', saving: 'Saving...', failed: 'Not saved', new: '' }
const Arrow = ({ flip }: { flip?: boolean }) => <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" style={flip ? { transform: 'scaleX(-1)' } : undefined}><path d="M7 4 3 8l4 4M3.5 8H12a4.5 4.5 0 0 1 0 9H8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" /></svg>

const UndoButtons = () => <><button type="button" class="btn icon" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!canUndo.value} onClick={stepBack}><Arrow /></button><button type="button" class="btn icon" aria-label="Redo" title="Redo (Ctrl+Y)" disabled={!canRedo.value} onClick={stepForward}><Arrow flip /></button></>

/** The name of the project. It always looks like a box to type in, and while typing a cross empties it in one go. */
function Name() {
  const box = useRef<HTMLInputElement>(null), title = project.value.meta.title, put = (title: string) => edit(p => ({ ...p, meta: { ...p.meta, title } }), 'title')
  return <span class="namebox">
    <input ref={box} class="title name" aria-label="Project name" title="Click to change the name" maxLength={80} value={title} placeholder="Type a name" spellcheck={false} onInput={e => put(e.currentTarget.value)}
      onBlur={e => { if (!e.currentTarget.value.trim()) put('Untitled project') }} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} />
    {/* The box keeps the focus, so that typing can go on at once */}
    {title && <button type="button" class="name-clear" aria-label="Clear the name" title="Clear the name" onPointerDown={e => e.preventDefault()} onMouseDown={e => e.preventDefault()} onClick={() => { put(''); box.current!.focus() }}><svg viewBox="0 0 14 14" width="12" height="12" aria-hidden="true"><path d="M2 2l10 10M12 2 2 12" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" /></svg></button>}
  </span>
}

export function TopBar() {
  const s = screen.value, l = lesson.value, bench = s === 'bench'
  const home = <button type="button" class="home-link" aria-label="Banao: go to the home page" title="Home page" onClick={goHome}><Logo /></button>
  if (!bench && s !== 'lesson') {
    const title = s === 'credits' ? 'Credits' : s === 'real' ? 'Build it for real' : s === 'organise' ? 'Plan a workshop' : plan.value ? 'Your lessons' : 'All lessons'
    // Somebody who is in a class has nothing to join: its lessons are the lessons. From the lessons for everybody there is a way back to it.
    const c = seat.value, mine = c?.me && !c.over ? c.aside ? 'My class' : null : undefined
    return <header class="site">{home}<h1 class="sr" tabIndex={-1}>{title}</h1><SiteNav here={s === 'lessons' ? 'lessons' : s === 'organise' ? 'plan' : s === 'credits' ? 'credits' : undefined} names={{ join: mine }} go={goPlace} /></header>
  }
  const title = !l ? '' : strict.value ? `Lesson ${place(l).n}: ${l.title}` : l.kind === 'lesson' ? `Lesson ${l.n}: ${l.title}` : `Challenge: ${l.title}`
  return <header class={bench ? '' : 'in-lesson'}>
    {home}
    {bench ? <><Back small /><h1 class="sr" tabIndex={-1}>Workbench</h1>
      <Name />
      <span class={`saved${saved.value === 'failed' ? ' bad' : ''}`} role="status">{SAVED[saved.value]}</span></>
      : <h1 class="title" tabIndex={-1}>{title}</h1>}
    <div class="tools"><UndoButtons /></div>
    {bench && <Piece from="../extras/ExtrasMenu.tsx" name="ExtrasMenu" what="Extras" quiet />}
    <Piece from="../save/FileMenu.tsx" name="FileMenu" what="Files" quiet />
  </header>
}
