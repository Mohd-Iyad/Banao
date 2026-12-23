import { Spark } from '../app/Spark'
import { isBoard } from '../parts/boards'
import { useEffect, useRef, useState } from 'preact/hooks'
import { goLesson, goLessons } from '../app/place'
import { PartPic } from '../app/PartPic'
import { Rich, Text } from '../app/Rich'
import { project, run } from '../app/store'
import { splitRef, type Ref } from '../model/types'
import { PARTS } from '../parts'
import * as C from './controller'
import { finished, type LessonState, NEXT_NAMES, STEP_NAMES } from './engine'
import { at, checking, earned, group, GROUP_NAMES, doneIds, follows, lesson, lessons, planned } from './state'
import { Hand } from '../live/Join'
import { Tick } from './LessonsPage'
import type { Hint, Lesson, Step } from './types'

const LATE = 20_000
/** True after 20 seconds in which `key` did not change */
function useLate(key: string) {
  const [late, setLate] = useState('')
  useEffect(() => { const t = setTimeout(() => setLate(key), LATE); return () => clearTimeout(t) }, [key])
  return late === key
}
const Pass = ({ children }: { children: string }) => <div class="pass" role="status"><Text>{children}</Text></div>
const No = ({ children }: { children: string }) => <div class="no" role="status"><Text>{children}</Text></div>

function Next({ children }: { children: string }) {
  const b = useRef<HTMLButtonElement>(null)
  useEffect(() => { b.current?.focus({ preventScroll: true }); b.current?.scrollIntoView({ block: 'nearest' }) }, [])
  return <div class="choices"><button type="button" class="btn main" ref={b} data-next onClick={C.next}>{children}</button></div>
}
const nextName = (l: Lesson, s: LessonState) => { const n = l.steps[s.step + 1]; return n ? `Next: ${NEXT_NAMES[n.kind]}` : 'Finish' }

function Choices({ of, s, row }: { of: { choices: string[]; answer: number }; s: LessonState; row?: boolean }) {
  return <div class={`choices${row && of.choices.every(c => c.length < 9) ? ' row' : ''}`} data-choices>{of.choices.map((c, i) =>
    <button type="button" key={i} class={`btn${s.ok && i === of.answer ? ' right' : s.picked === i ? ' wrong' : ''}`} aria-pressed={s.picked === i} disabled={s.ok && s.picked !== i && i !== of.answer} onClick={() => C.pick(i)}><Rich>{c}</Rich></button>)}</div>
}

const pinName = (r: Ref) => {
  const [id, pin] = splitRef(r), def = PARTS[project.value.parts.find(p => p.id === id)?.type ?? ''], p = def?.pins.find(x => x.id === pin)
  return !def || !p ? pin : p.hole ? `Hole ${pin}` : isBoard(def.type) ? p.name : `${def.name}: ${p.name}`
}
const low = (s: string) => s.replace(/^Hole/, 'hole')
const PartTile = ({ type }: { type: string }) => <span class="partpic"><PartPic type={type} /></span>

function Build({ st }: { st: Extract<Step, { kind: 'build' }> }) {
  const done = C.tasks.value, now = done.indexOf(false), wrong = C.wrong.value, late = useLate(`${st.intro}${now}`)
  return <><Text>{st.intro}</Text>
    <ol class="tasks">{st.tasks.map((t, i) => <li key={i} class={done[i] ? 'did' : i === now ? 'cur' : ''}>
      <span class="box">{done[i] && <Tick />}</span>
      <div><Rich>{t.say}</Rich>{done[i] && <span class="sr"> Done</span>}
        {i === now && t.part && <PartTile type={t.part.type} />}
        {i === now && t.wire && <span class="ends"><span>{pinName(t.wire[0])}</span><i /><span>{pinName(t.wire[1])}</span></span>}
        {i === now && wrong && <div class="no" role="status" data-choices><p>The wire from <b>{low(pinName(wrong.from))}</b> to <b>{low(pinName(wrong.to))}</b> is in the wrong place. Remove it and try again.</p><button type="button" class="btn small" onClick={C.dropWrong}>Remove this wire</button></div>}
        {i === now && late && <button type="button" class="btn small" onClick={() => C.doTask(i)}>Do it for me</button>}</div>
    </li>)}</ol></>
}

function Hints({ hints, s }: { hints: readonly Hint[]; s: LessonState }) {
  return <>{hints.slice(0, s.hints).map((h, i) => <div class="hint" key={i} role={i === s.hints - 1 ? 'status' : undefined}><b>Hint {i + 1}</b> <Rich>{h.say}</Rich></div>)}
    {s.hints < 3 && <div class="choices"><button type="button" class="btn" onClick={C.hint}>{s.hints ? 'Another hint' : 'Give me a hint'}</button></div>}</>
}
const Verdict = ({ s }: { s: LessonState }) => checking.value || run.value === 'compiling' ? <p class="quiet">Testing your circuit...</p> : s.no ? <No>{s.no}</No> : null

/** What a beginner may type in a challenge, like a box of blocks */
const Pieces = ({ of, where }: { of: { code: string; does: string }[]; where?: string }) => <section class="pieces" aria-label="What you can type"><h4>What you can type</h4>
  <dl>{of.map(p => <div key={p.code}><dt><code>{p.code}</code></dt><dd><Rich>{p.does}</Rich></dd></div>)}</dl>
  <h4>Where to type</h4><p><Rich>{where ?? 'In the code box, inside `loop`, between its `{` and `}`.'}</Rich> Click at the end of a line and press Enter, then type the new line there.</p></section>

function Change({ st, s, l }: { st: Extract<Step, { kind: 'change' }>; s: LessonState; l: Lesson }) {
  const e = st.edits[s.edit], late = useLate(`${s.edit}`)
  if (s.ok) return <><Pass>{e.pass}</Pass><Next>{s.edit < st.edits.length - 1 ? 'Next: one more change' : nextName(l, s)}</Next></>
  return <><Text>{e.say}</Text>{e.example && <><p class="quiet">It looks like this:</p><pre class="eg" tabIndex={0}>{e.example}</pre></>}<Verdict s={s} />
    {(late || s.no) && <div class="choices"><button type="button" class="btn" onClick={C.typeAnswer}>Type it for me</button></div>}
    {st.edits.length > 1 && <p class="quiet">Change {s.edit + 1} of {st.edits.length}</p>}</>
}

function Read({ st, s, l }: { st: Extract<Step, { kind: 'read' }>; s: LessonState; l: Lesson }) {
  const p = st.parts[s.part], first = useRef<HTMLButtonElement>(null)
  useEffect(() => { if (s.part) first.current?.focus({ preventScroll: true }) }, [s.part])
  if (p) return <>{p.say.map((t, i) => <Text key={i}>{t}</Text>)}
    <div class="pair">{s.part > 0 && <button type="button" class="btn" onClick={() => C.morePart(-1)}>Back</button>}<button type="button" class="btn main" ref={first} onClick={() => C.morePart(1)}>{s.part < st.parts.length - 1 ? 'Next part' : 'I am ready'}</button></div>
    <p class="quiet">Part {s.part + 1} of {st.parts.length}</p></>
  return <><p>Quick question. <Rich>{st.quiz.ask}</Rich></p><Choices of={st.quiz} s={s} row />
    {s.ok ? <><Pass>{st.quiz.right}</Pass><Next>{nextName(l, s)}</Next></> : <>{s.picked !== null && <No>{`${st.quiz.wrong}\n\nTry another answer.`}</No>}
      <div class="choices"><button type="button" class="btn" onClick={() => C.morePart(-1)}>Read the lines again</button></div></>}</>
}

function Body({ l, s }: { l: Lesson; s: LessonState }) {
  const p = C.mistake.value, lost = C.whole.value
  if (lost && !s.ok) return <div class="no" role="status" data-choices><p>Something that belongs to this circuit is missing, so the lesson cannot work.</p><button type="button" class="btn small" onClick={C.restore}>Put it back</button></div>
  return <>{p && !s.ok && <div class="no" role="status"><p>The code has a small mistake, so it cannot run yet.</p><p>Look at line {p.line}. {p.title}</p><p>Or click <b>Reset code</b> to start again.</p></div>}<Now l={l} s={p ? { ...s, no: null } : s} /></>
}
function Now({ l, s }: { l: Lesson; s: LessonState }) {
  const st = l.steps[s.step], running = run.value === 'running'
  if (st.kind === 'predict') return <><Text>{st.ask}</Text><Choices of={st} s={s} />
    {s.ok && <>{s.picked === st.answer ? <Pass>{`You are right. ${st.why}`}</Pass> : <div class="learn" role="status"><Text>{`Good try. ${st.why}`}</Text></div>}<Next>{nextName(l, s)}</Next></>}</>
  if (st.kind === 'build') return <><Build st={st} />{s.ok && <><Pass>The circuit is ready.</Pass><Next>{nextName(l, s)}</Next></>}</>
  if (st.kind === 'run' || st.kind === 'measure') {
    const q = st.kind === 'run' ? l.steps.find(x => x.kind === 'predict') : undefined, guess = q?.kind === 'predict' && s.guess !== null ? q : null
    return <>{st.kind === 'run' ? <Text>{running || s.ok ? st.then : st.say}</Text> : <>{!running && !s.ok && <p>Click <b>Run</b> so the numbers show again.</p>}<Text>{st.say}</Text></>}
      {!s.ok && running && guess && <p>You said: <b>{guess.choices[s.guess!]}</b></p>}
      {s.ok && <><Pass>{guess && s.guess === guess.answer ? `${st.pass}\n\nYou were right.` : st.pass}</Pass><Next>{nextName(l, s)}</Next></>}</>
  }
  if (st.kind === 'read') return <Read st={st} s={s} l={l} />
  if (st.kind === 'change') return <Change st={st} s={s} l={l} />
  if (s.ok) return <><Pass>{st.pass}</Pass>{s.step < l.steps.length - 1 ? <Next>{nextName(l, s)}</Next> : <End l={l} s={s} />}</>
  return <><Text>{st.say}</Text>{!/click \*\*Run/i.test(st.say) && <p>Click <b>Run</b> to check your answer.</p>}<Verdict s={s} /><Hints hints={st.hints} s={s} />
    {st.kind === 'challenge' && s.hints >= 3 && <div class="choices"><button type="button" class="btn" onClick={C.typeAnswer}>Type it for me</button></div>}
    {st.kind === 'challenge' && <Pieces of={st.pieces} where={st.where} />}</>
}

/** After the last step: what to open next, right here */
function End({ l, s }: { l: Lesson; s: LessonState }) {
  const did = finished(l, s), after = did ? follows(l) : lessons.value.find(x => x.kind === l.kind && x.n === l.n + 1), b = useRef<HTMLButtonElement>(null)
  useEffect(() => { b.current?.focus({ preventScroll: true }) }, [])
  const mates = lessons.value.filter(x => group(x) === group(l)), ticks = mates.filter(x => doneIds.value.includes(x.id)).length
  return <>{did && <Spark />}<p class={did ? 'complete' : ''} role="status">{did ? <><b>{l.title} is complete</b><span>{ticks === mates.length ? `That was the last one: all ${ticks} are done.` : `${ticks} of ${mates.length} done here. ${mates.length - ticks} to go.`}</span></> : <>You skipped the last step, so <b>{l.title}</b> has no tick yet. You can come back to it any time.</>}</p>
    <div class="choices">{did && earned.value && planned.value.includes(l) && <button type="button" class="btn main" onClick={goLessons}>Get your certificate</button>}
      {after && <button type="button" class="btn main" ref={b} data-next onClick={() => goLesson(after.id)}>Next: {after.title}</button>}
      <button type="button" class={`btn${after ? '' : ' main'}`} ref={after ? undefined : b} data-next={!after} onClick={goLessons}>All lessons</button></div></>
}

export function LessonPanel() {
  const l = lesson.value, s = at.value, now = useRef<HTMLLIElement>(null)
  const bad = C.mistake.value, lost = C.whole.value, wrong = C.wrong.value
  useEffect(() => { now.current?.scrollIntoView({ block: 'nearest' }) }, [s?.step, s?.ok])
  // News can be lower than the panel shows: bring it into sight, with the button below it
  const news = (what: string) => { const all = now.current?.querySelectorAll(what), e = all?.[all.length - 1]; e?.nextElementSibling?.scrollIntoView({ block: 'nearest' }); e?.scrollIntoView({ block: 'nearest' }) }
  useEffect(() => { if (s?.hints) news('.hint') }, [s?.hints])
  useEffect(() => { if (s?.no || bad || lost || wrong) news('.no') }, [s?.no, bad, lost, wrong])
  if (!l || !s) return null
  const kind = group(l), mates = lessons.value.filter(x => group(x) === kind).sort((a, b) => a.n - b.n), place = `${mates.indexOf(l) + 1} of ${mates.length}`
  return <><div class="crumb">{kind === 'challenges' ? GROUP_NAMES[kind] : `${GROUP_NAMES[kind]} ${place}`}<button type="button" class="btn small" onClick={goLessons}>All lessons</button></div>
    <h2>{l.title}</h2>
    <ol class="steps">{l.steps.map((st, i) => {
      const cur = i === s.step, ok = s.passed[i], name = STEP_NAMES[st.kind]
      return <li key={i} ref={cur ? now : undefined} class={`${ok ? 'done' : ''}${cur ? ' now' : ''}${i <= s.reached ? '' : ' later'}`} aria-current={cur ? 'step' : undefined}>
        <span class="plug" aria-hidden="true">{ok ? <Tick /> : i + 1}</span>
        <h3>{!cur && i <= s.reached ? <button type="button" class="stepname" onClick={() => C.goTo(i)}>{name}</button> : name}{ok && <span class="sr"> (done)</span>}</h3>
        {cur && <div class="body">{s.ended ? <End l={l} s={s} /> : <Body l={l} s={s} />}
          {!s.ok && !s.ended && <button type="button" class="link skip" onClick={C.skip}>Skip this step</button>}</div>}
      </li> })}</ol><Hand /></>
}
