import { useEffect, useState } from 'preact/hooks'
import { preloadCompiler } from '../compiler/client'
import { Home } from './Home'
import { Guide } from '../guide/Guide'
import { watchLessons } from '../lessons/controller'
import { lesson } from '../lessons/state'
import { LessonsPage } from '../lessons/LessonsPage'
import { toggleRun, watchCode } from './actions'
import { Loading } from './Loading'
import { loadAll } from './load'
import { Piece } from './pieces'
import { watchClass } from '../live/student'
import { watchLinks } from '../share/open'
import { begin } from './place'
import { screen } from './store'
import { Tip } from './Tip'
import { TopBar } from './TopBar'
import { Workspace } from './Workspace'

/** The plug arrives in 160 ms, then the screen fades. The page below can be used at once. */
const FADE = 400
export function App() {
  const s = screen.value, l = lesson.value, [open, setOpen] = useState(false), [curtain, setCurtain] = useState(true)
  const start = () => setOpen(was => { if (!was) { begin(); watchLinks(); setTimeout(() => setCurtain(false), FADE); setTimeout(preloadCompiler, FADE) } return true })
  useEffect(() => { loadAll().then(start, () => {}) }, [])
  useEffect(() => {
    const stops = [watchCode(), watchLessons(), watchClass()]
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || !(e.ctrlKey || e.metaKey) || e.altKey || e.repeat || screen.peek() !== 'lesson' && screen.peek() !== 'bench') return
      e.preventDefault(); e.stopPropagation(); toggleRun()
    }
    addEventListener('keydown', key, true); return () => { removeEventListener('keydown', key, true); stops.forEach(f => f()) }
  }, [])
  useEffect(() => { document.title = s === 'lesson' && l ? `${l.title} - Banao` : s === 'bench' ? 'Workbench - Banao' : s === 'lessons' ? 'Workshop - Banao' : s === 'credits' ? 'Credits - Banao' : s === 'organise' ? 'Plan a workshop - Banao' : s === 'certificate' ? 'Certificate - Banao' : 'Banao: build and code circuits' }, [s, l])
  return <>
    {open && (s === 'hello' ? <Home /> : <div class="app">
      <TopBar />
      {s === 'lessons' ? <LessonsPage /> : s === 'credits' ? <div class="page"><Piece from="./Credits.tsx" name="Credits" what="The credits" /></div> : s === 'real' ? <div class="page"><Piece from="../extras/RealPage.tsx" name="RealPage" what="This page" /></div> : s === 'organise' ? <div class="page"><Piece from="../organise/Organise.tsx" name="Organise" what="This page" /></div> : s === 'certificate' ? <div class="page"><Piece from="../organise/CertificatePage.tsx" name="CertificatePage" what="The certificate" /></div> : <Workspace key={s} />}
      <Guide />
    </div>)}
    <Tip />
    {curtain && <Loading leaving={open} onSkip={start} />}
  </>
}
