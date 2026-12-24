import { useState } from 'preact/hooks'
import { version } from '../../package.json'
import { step } from '../lessons/controller'
import { lesson, unseen } from '../lessons/state'
import { Piece } from './pieces'
import Versions from './Versions'
import { instrumentsOpen, mode, screen, searching } from './store'

export const MadeBy = () => <span class="made-by">Designed &amp; Developed by Mohd Iyad<span class="helped"> · Additional Testing by Salsabeel K.</span></span>
/** The number in package.json. Two clicks, or Enter, open the list of versions. */
export function VersionName() {
  const [open, setOpen] = useState(false)
  return <><button type="button" class="version" title="Click twice to see what is new" aria-label={`Banao version ${version}: what is new`} onDblClick={() => setOpen(true)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen(true) } }}>Banao v{version}</button>{open && <Versions close={() => setOpen(false)} />}</>
}

/** The instruments and the list of problems. Fix and Challenge steps and the game Hide a fault do not give the cause away. */
export function FootBar() {
  const kind = screen.value === 'lesson' ? step.value?.kind : null
  return <footer class="foot"><Piece from="../instruments/InstrumentsBar.tsx" name="InstrumentsBar" what="The instruments" with={{ advanced: mode.value === 'advanced' || !!lesson.value?.scope, hideCauses: kind === 'fix' || kind === 'challenge' || unseen.value || searching.value }} />{!instrumentsOpen.value && <><VersionName /><MadeBy /></>}</footer>
}
