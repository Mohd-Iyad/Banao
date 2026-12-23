import Canvas from '../editor/Canvas'
import { finishedCircuit } from '../lessons/build'
import { step } from '../lessons/controller'
import { lessons } from '../lessons/state'
import { openFile } from '../save/actions'
import { panel } from '../extras/panel'
import { goBench } from './place'
import { readOnly, screen, searching } from './store'

function startWithBlink() {
  const l = lessons.peek().find(x => x.id === 'first-light'); if (!l) return
  const p = finishedCircuit(l); goBench({ ...p, meta: { ...p.meta, title: 'Blink' } })
}
/** The wiring area with what the page knows: secrets of the step or the game, files that may only be looked at, ways to begin */
export default function Wiring() {
  const bench = screen.value === 'bench', kind = bench ? null : step.value?.kind
  return <Canvas readOnly={bench && readOnly.value !== null} explain={kind !== 'fix' && kind !== 'challenge' && !searching.value}>
    {bench && <><button type="button" class="btn main" onClick={startWithBlink}>Start with Blink</button><button type="button" class="btn" onClick={() => { panel.value = 'examples' }}>Browse examples</button><button type="button" class="btn" onClick={e => openFile(e.currentTarget)}>Open a file</button></>}
  </Canvas>
}
