import { useEffect, useState } from 'preact/hooks'
import { preloadCompiler } from '../compiler/client'
import { Guide } from '../guide/Guide'
import { watchLessons } from '../lessons/controller'
import { LessonsPage } from '../lessons/LessonsPage'
import { toggleRun, watchCode } from './actions'
import { Loading } from './Loading'
import { loadAll } from './load'
import { Piece } from './pieces'
import { begin } from './place'
import { screen } from './store'
import { Tip } from './Tip'
import { TopBar } from './TopBar'
import { Welcome } from './Welcome'
import { Workspace } from './Workspace'

const FADE = 240
export function App() {
  const s = screen.value, [open, setOpen] = useState(false), [curtain, setCurtain] = useState(true)
  const start = () => setOpen(was => { if (!was) { begin(); setTimeout(() => setCurtain(false), FADE); setTimeout(preloadCompiler, FADE) } return true })
  useEffect(() => { loadAll().then(start, () => {}) }, [])
  useEffect(() => {
    const stops = [watchCode(), watchLessons()]
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || !(e.ctrlKey || e.metaKey) || e.altKey || e.repeat || screen.peek() !== 'lesson' && screen.peek() !== 'bench') return
      e.preventDefault(); e.stopPropagation(); toggleRun()
    }
    addEventListener('keydown', key, true); return () => { removeEventListener('keydown', key, true); stops.forEach(f => f()) }
  }, [])
  useEffect(() => { document.title = s === 'lesson' ? 'Lesson: Banao' : s === 'bench' ? 'Workbench: Banao' : 'Banao: build and code circuits' }, [s])
  return <>
    {open && (s === 'hello' ? <Welcome /> : <div class="app">
      <TopBar />
      {s === 'lessons' ? <LessonsPage /> : s === 'credits' ? <div class="page"><Piece from="./Credits.tsx" name="Credits" what="The credits" /></div> : s === 'real' ? <div class="page"><Piece from="../extras/RealPage.tsx" name="RealPage" what="This page" /></div> : <Workspace key={s} />}
      <Guide />
    </div>)}
    <Tip />
    {curtain && <Loading leaving={open} onSkip={start} />}
  </>
}
