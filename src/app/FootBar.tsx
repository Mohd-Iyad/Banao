import { step } from '../lessons/controller'
import { Piece } from './pieces'
import { screen } from './store'

/** The instruments and the list of problems. Fix and Challenge steps do not give the cause away. */
export function FootBar() {
  const kind = screen.value === 'lesson' ? step.value?.kind : null
  return <footer class="foot"><Piece from="../instruments/InstrumentsBar.tsx" name="InstrumentsBar" what="The instruments" with={{ hideCauses: kind === 'fix' || kind === 'challenge' }} /></footer>
}
