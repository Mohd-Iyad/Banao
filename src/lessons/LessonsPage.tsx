import { Fragment } from 'preact'
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { TopRow } from '../app/Back'
import { backToPlanning, goLesson, goOrganise, landing } from '../app/place'
import { PartPic } from '../app/PartPic'
import { doneIds, earned, type Group, group, GROUP_NAMES, lessons, nextLesson, plan, planned } from './state'
import { allowed } from '../organise/access'
import { Finish } from '../live/Finish'
import { Aside, Join, Leave, Seated } from '../live/Join'
import { inClass, quit } from '../live/student'
import type { Lesson } from './types'
import { type Card, wirePaths } from './wire'

export const Tick = () => <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10.5 8.2 15 16 5.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" /></svg>

/** One wire joins the lessons in order: out of the right side of a card, into the left side of the next */
function LessonWire({ count }: { count: number }) {
  const svg = useRef<SVGSVGElement>(null), [cards, setCards] = useState<Card[]>([])
  useLayoutEffect(() => {
    const grid = svg.current!.parentElement!
    const measure = () => setCards([...grid.querySelectorAll<HTMLElement>('.lcard')].map(e => ({ l: e.offsetLeft, r: e.offsetLeft + e.offsetWidth, y: e.offsetTop + e.offsetHeight / 2, b: e.offsetTop + e.offsetHeight })))
    measure(); const o = new ResizeObserver(measure); o.observe(grid); return () => o.disconnect()
  }, [count])
  return <svg ref={svg} class="lwire" aria-hidden="true" fill="none">{wirePaths(cards).map(({ d, plugs }, i) => <g key={i}>
    <path d={d} stroke="#141A2C" stroke-width="8" /><path d={d} stroke="#2A4BA0" stroke-width="5" /><path d={plugs} stroke="#141A2C" stroke-width="14" />
  </g>)}</svg>
}

function LessonCard({ l, n = l.n }: { l: Lesson; n?: number }) {
  const done = doneIds.value.includes(l.id), next = nextLesson.value?.id === l.id
  return <button type="button" class={`lcard${done ? ' did' : ''}${next ? ' next' : ''}`} data-id={l.id} onClick={() => goLesson(l.id)}>
    {next && <span class="point to-above here" aria-hidden="true">{doneIds.value.length ? 'Open this one next' : 'Start here'}</span>}
    <span class="num">{done ? <Tick /> : n}</span>
    <span><b>{l.title}</b><small>{l.about}</small>{done ? <small class="okay">Complete</small> : next && <small class="go">Open lesson</small>}</span>
    <span class="th" aria-hidden="true">{l.shows.slice(0, 2).map(t => <PartPic key={t} type={t} />)}</span>
  </button>
}
const Cards = ({ of, count }: { of: Lesson[]; /** Numbers from 1, not the lessons' own */ count?: boolean }) => <div class={`lgrid${count && of.length < 4 ? ` few n${of.length}` : ''}${of.findIndex(l => l.id === nextLesson.value?.id) < 3 && of.some(l => l.id === nextLesson.value?.id) ? ' room' : ''}`}><LessonWire count={of.length} />{of.map((l, i) => <LessonCard key={l.id} l={l} n={count ? i + 1 : undefined} />)}</div>

/** Before the name is given: what the class is going to build. Nothing here can be clicked yet. */
const Soon = ({ of }: { of: Lesson[] }) => <div class="soon"><h3>{of.length > 1 ? `You will do ${of.length} lessons` : 'You will do one lesson'}</h3><ol>{of.slice(0, 6).map(l => <li key={l.id}><span aria-hidden="true">{l.shows.slice(0, 2).map(t => <PartPic key={t} type={t} />)}</span><b>{l.title}</b><small>{l.about}</small></li>)}</ol>{of.length > 6 && <p>and {of.length - 6} more</p>}</div>

export function LessonsPage() {
  const by = (g: Group) => lessons.value.filter(l => group(l) === g).sort((a, b) => a.n - b.n), main = by('lessons'), challenges = by('challenges')
  const count = (of: Lesson[]) => of.filter(l => doneIds.value.includes(l.id)).length, done = count(main), page = useRef<HTMLElement>(null), upNext = nextLesson.value
  useEffect(() => { const { top, card } = landing; landing.top = 0; landing.card = null; if (card) page.current?.querySelector(`[data-id="${card}"]`)?.scrollIntoView({ block: 'nearest' }); else if (top) page.current?.closest('.page')?.scrollTo(0, top); else if (doneIds.peek().length) page.current?.querySelector('.lcard.next')?.scrollIntoView({ block: 'nearest' }) }, [])
  const joining = inClass.value && !inClass.value.me && !inClass.value.over, mine = planned.value, own = count(mine)
  const rest = <>
    {upNext && !mine.length && <section class="upnext"><div><h2>{doneIds.value.length ? 'Carry on with the workshop' : 'Welcome to the workshop'}</h2>
      <p>{doneIds.value.length ? `Next: ${upNext.title}. ${upNext.about}.` : 'You learn by doing: build a circuit, run its code, then fix and change it.'}</p>
      <button type="button" class="btn main" onClick={() => goLesson(upNext.id)}>{upNext.kind === 'lesson' ? `Open lesson ${upNext.n}` : 'Open the challenge'}</button></div>
      <span class="pics" aria-hidden="true">{upNext.shows.slice(0, 2).map(t => <PartPic key={t} type={t} />)}</span></section>}
    <h2>All lessons</h2>
    <p>{!main.length ? 'The lessons are not ready yet.' : done === main.length ? `All ${done} complete.` : done ? `${done} of ${main.length} complete. Follow the wire to the next one.` : 'Start at 1 and follow the wire.'}</p>
    <Cards of={main} />
    {challenges.length > 0 && <><h2>Challenges</h2><p>Each one uses what the lessons teach. {count(challenges) > 0 && `${count(challenges)} of ${challenges.length} complete.`}</p>
      <div class="chal">{challenges.map(l => { const did = doneIds.value.includes(l.id); return <button type="button" key={l.id} data-id={l.id} class={`${did ? 'did' : ''}${nextLesson.value?.id === l.id ? ' next' : ''}`} onClick={() => goLesson(l.id)}>
        <b>{l.title}</b><small>{l.about}</small>{did && <small class="okay"><Tick />Complete</small>}</button> })}</div></>}
    {([['motors', 'For when the first lessons feel easy.'], ['screens', 'Show words, notice people and go online.'], ['engineer', 'Send signals, keep time, remember, and find hidden faults.']] as const).map(([g, say]) => { const of = by(g); return of.length > 0 && <Fragment key={g}><h2>{GROUP_NAMES[g]}</h2><p>{say} {count(of) > 0 && `${count(of)} of ${of.length} complete.`}</p><Cards of={of} /></Fragment> })}
  </>
  if (joining && mine.length) return <main class="lessons mid" ref={page}><TopRow /><div class="welcome"><h2>{plan.value!.title || 'Your workshop'}</h2><Join /><Soon of={mine} /></div></main>
  const plain = mine.length > 0 && !inClass.value?.me
  return <main class={`lessons${mine.length ? ' mid' : ''}`} ref={page}>
    {allowed.value && mine.length ? <TopRow to="Back to planning" go={() => { plan.value = null; backToPlanning() }} /> : <TopRow>{mine.length ? plain ? own < mine.length && !inClass.value && <Leave what="this workshop" /> : !inClass.value?.over && <Seated /> : <Aside />}</TopRow>}
    <div>
    {earned.value && !joining && <Finish title={plan.value!.title} plain={plan.value!.plain} />}
    {mine.length > 0 ? <>{inClass.value?.over && <Seated />}<div class={`planhead${mine.length < 4 ? ' few' : ''}`}><div><h2>{plan.value!.title || 'Your workshop'}</h2><p>{own ? `${own} of ${mine.length} complete. ` : ''}{own < mine.length ? own ? 'Follow the wire to the next one.' : 'Start at 1 and follow the wire.' : 'Open one again whenever you like.'}</p></div>
      {/* Students keep to the organiser's lessons until all of them are done */}
      {!allowed.value && own === mine.length && !(inClass.value?.me && !inClass.value.over && !inClass.value.asked && !plan.value!.plain) && <button type="button" class="btn" onClick={quit}>Show all lessons</button>}</div>
      <Cards of={mine} count /></> : rest}
    {!mine.length && <section class="teach"><p><b>Teaching a group?</b> Choose lessons, send one link, and print a plan with all the answers.</p><button type="button" class="btn" onClick={goOrganise}>Plan a workshop <i class="pro-chip">Pro</i></button></section>}
    </div>
  </main>
}
