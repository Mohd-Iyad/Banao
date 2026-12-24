import { step } from '../lessons/controller'
import { lesson, unseen } from '../lessons/state'
import { Piece } from './pieces'
import { goCredits } from './place'
import { MadeBy } from './MadeBy'
import { VersionName } from './VersionName'
import { instrumentsOpen, mode, screen, searching } from './store'

/** Under every page outside the simulator, always the same and always at the bottom */
export const PageFoot = () => <footer class="fine"><span>Banao is independent and not endorsed by Arduino. <button type="button" class="link" onClick={goCredits}>Credits and licences</button></span><VersionName /><MadeBy /></footer>

/** The instruments and the list of problems. Fix and Challenge steps and the game Hide a fault do not give the cause away. */
export function FootBar() {
  const kind = screen.value === 'lesson' ? step.value?.kind : null
  return <footer class="foot"><Piece from="../instruments/InstrumentsBar.tsx" name="InstrumentsBar" what="The instruments" with={{ advanced: mode.value === 'advanced' || !!lesson.value?.scope, hideCauses: kind === 'fix' || kind === 'challenge' || unseen.value || searching.value }} />{!instrumentsOpen.value && <><VersionName /><MadeBy /></>}</footer>
}
