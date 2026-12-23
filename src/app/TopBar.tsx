import { lesson } from '../lessons/state'
import { stepBack, stepForward } from './actions'
import { Logo } from './Logo'
import { Piece } from './pieces'
import { goBench, goLessons } from './place'
import { canRedo, canUndo, edit, mode, project, saved, screen } from './store'

const SAVED = { saved: 'Saved in this browser, not exported', saving: 'Saving...', failed: 'Not saved', new: '' }
const Arrow = ({ flip }: { flip?: boolean }) => <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" style={flip ? { transform: 'scaleX(-1)' } : undefined}><path d="M7 4 3 8l4 4M3.5 8H12a4.5 4.5 0 0 1 0 9H8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" /></svg>

export function TopBar() {
  const s = screen.value, l = lesson.value, bench = s === 'bench'
  const title = s === 'lesson' && l ? l.kind === 'lesson' ? `Lesson ${l.n}: ${l.title}` : `Challenge: ${l.title}` : s === 'credits' ? 'Credits' : s === 'real' ? 'Build it for real' : 'All lessons'
  return <header>
    <Logo />
    <div class="seg" role="group" aria-label="Mode">
      <button type="button" aria-pressed={mode.value === 'workshop'} onClick={() => goLessons()}>Workshop</button>
      <button type="button" aria-pressed={mode.value === 'advanced'} onClick={() => { if (!bench) goBench() }}>Advanced</button>
    </div>
    {bench ? <><h1 class="sr" tabIndex={-1}>Workbench</h1>
      <input class="title name" aria-label="Project name" maxLength={80} value={project.value.meta.title} onInput={e => { const title = e.currentTarget.value; edit(p => ({ ...p, meta: { ...p.meta, title } }), 'title') }}
        onBlur={e => { if (!e.currentTarget.value.trim()) edit(p => ({ ...p, meta: { ...p.meta, title: 'Untitled project' } }), 'title') }} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} />
      <div class="tools"><button type="button" class="btn icon" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!canUndo.value} onClick={stepBack}><Arrow /></button><button type="button" class="btn icon" aria-label="Redo" title="Redo (Ctrl+Y)" disabled={!canRedo.value} onClick={stepForward}><Arrow flip /></button></div>
      <Piece from="../extras/ExtrasMenu.tsx" name="ExtrasMenu" what="Extras" quiet /></>
      : <h1 class="title" tabIndex={-1}>{title}</h1>}
    {bench && <span class={`saved${saved.value === 'failed' ? ' bad' : ''}`} role="status">{SAVED[saved.value]}</span>}
    <Piece from="../save/FileMenu.tsx" name="FileMenu" what="Files" quiet />
  </header>
}
