import { version } from '../../package.json'
import { step } from '../lessons/controller'
import { Piece } from './pieces'
import { instrumentsOpen, screen } from './store'

export const MadeBy = () => <span class="made-by">Developed by Mohammed Iyad</span>
/** The number in package.json */
export const VersionName = () => <span class="version">Banao v{version}</span>

/** The instruments and the list of problems. Fix and Challenge steps do not give the cause away. */
export function FootBar() {
  const kind = screen.value === 'lesson' ? step.value?.kind : null
  return <footer class="foot"><Piece from="../instruments/InstrumentsBar.tsx" name="InstrumentsBar" what="The instruments" with={{ hideCauses: kind === 'fix' || kind === 'challenge' }} />{!instrumentsOpen.value && <><VersionName /><MadeBy /></>}</footer>
}
