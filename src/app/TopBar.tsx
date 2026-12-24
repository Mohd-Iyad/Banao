import { useRef } from 'preact/hooks'
import { lesson, place, plan, strict } from '../lessons/state'
import { stepBack, stepForward } from './actions'
import { Back } from './Back'
import { Logo } from './Logo'
import { Piece } from './pieces'
import { goHome } from './place'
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
  const title = s === 'lesson' && l ? strict.value ? `Lesson ${place(l).n}: ${l.title}` : l.kind === 'lesson' ? `Lesson ${l.n}: ${l.title}` : `Challenge: ${l.title}` : s === 'credits' ? 'Credits' : s === 'real' ? 'Build it for real' : s === 'organise' ? 'Plan a workshop' : plan.value ? 'Your lessons' : 'All lessons'
  return <header>
    <button type="button" class="home-link" aria-label="Banao: go to the home page" title="Home page" onClick={goHome}><Logo /></button>
    {bench ? <Back small /> : s !== 'credits' && s !== 'organise' && <span class="where">{s === 'real' ? 'Advanced' : 'Workshop'}</span>}
    {bench ? <><h1 class="sr" tabIndex={-1}>Workbench</h1>
      <Name />
      <span class={`saved${saved.value === 'failed' ? ' bad' : ''}`} role="status">{SAVED[saved.value]}</span>
      <div class="tools"><UndoButtons /></div>
      <Piece from="../extras/ExtrasMenu.tsx" name="ExtrasMenu" what="Extras" quiet /></>
      : <h1 class="title" tabIndex={-1}>{title}</h1>}
    {s === 'lesson' && <div class="tools"><UndoButtons /></div>}
    {/* There is no circuit to save on the other pages */}
    {(bench || s === 'lesson') && <Piece from="../save/FileMenu.tsx" name="FileMenu" what="Files" quiet />}
  </header>
}
