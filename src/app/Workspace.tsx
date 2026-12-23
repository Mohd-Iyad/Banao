import { useEffect, useState } from 'preact/hooks'
import { LessonPanel } from '../lessons/LessonPanel'
import { measured } from '../lessons/expect'
import { lesson, lessonCode } from '../lessons/state'
import { nudge } from './bridge'
import { FootBar } from './FootBar'
import { Piece } from './pieces'
import { RunRow } from './RunRow'
import { splitRef } from '../model/types'
import { frame, nets, project, screen, view } from './store'
import { boardOf } from '../parts/boards'
import { MakingCard } from './MakingCard'

/** The voltage a lesson measures, shown beside the number the code prints */
function useVolts() {
  const m = lesson.value?.steps.find(s => s.kind === 'measure'); if (m?.kind !== 'measure') return undefined
  const r = 'ref' in m.point.at ? m.point.at.ref : measured(m.until); if (!r) return undefined
  return { label: `Voltage at ${splitRef(r)[0] === boardOf(project.value)?.id ? 'pin' : 'hole'} ${splitRef(r)[1]}`, value: frame.value?.volts[nets.value.of(r)] ?? null }
}

/** The lesson and the workbench share this: steps or parts, the circuit, the code */
export function Workspace() {
  const bench = screen.value === 'bench', [opened3D, set3D] = useState(view.value === '3d'), [drawer, setDrawer] = useState(false), [codeOpen, setCode] = useState(false)
  useEffect(() => { if (view.value === '3d') set3D(true); nudge() }, [view.value])
  useEffect(nudge, [drawer, codeOpen])
  return <div class={`work ${bench ? 'bench' : 'lesson'}${drawer ? ' drawer-open' : ''}${codeOpen ? ' code-open' : ''}`}>
    <aside class="left" aria-label={bench ? 'Parts' : 'Lesson steps'}>
      {bench ? <><button type="button" class="btn small drawer-toggle" aria-expanded={drawer} onClick={() => setDrawer(!drawer)}>{drawer ? 'Close' : 'Parts'}</button>
        <div class="drawer" data-guide="parts"><Piece from="../editor/PartsDrawer.tsx" name="PartsDrawer" what="The parts" /></div></> : <LessonPanel />}
    </aside>
    <main class="stage" aria-label="Circuit">
      <div class="view2d" hidden={view.value !== '2d'}><Piece from="./Wiring.tsx" name="Wiring" what="The wiring area" /></div>
      {(opened3D || view.value === '3d') && <div class="view3d" hidden={view.value !== '3d'}><Piece from="../view3d/View3D.tsx" name="View3D" what="The 3D view" with={{ active: view.value === '3d' }} /></div>}
      <div class="over"><div class="seg" role="group" aria-label="View" data-guide="view">
        <button type="button" aria-pressed={view.value === '2d'} onClick={() => { view.value = '2d' }}>Wiring</button><button type="button" aria-pressed={view.value === '3d'} onClick={() => { view.value = '3d' }}>3D view</button></div></div>
    </main>
    <section class="code" aria-label="Code and Serial monitor">
      <RunRow />
      <button type="button" class="btn small code-toggle" aria-expanded={codeOpen} onClick={() => setCode(!codeOpen)}>{codeOpen ? 'Hide the code' : 'Show the code'}</button>
      <div class="codebox"><Piece from="../code/CodePanel.tsx" name="CodePanel" what="The code box" with={{ resetTo: lessonCode.value, volts: useVolts() }} /><MakingCard /></div>
    </section>
    <FootBar />
  </div>
}
