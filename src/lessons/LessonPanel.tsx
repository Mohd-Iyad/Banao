import { Spark } from '../app/Spark'
import { isBoard } from '../parts/boards'
import type { ComponentChildren } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { Back } from '../app/Back'
import { goLesson, goLessons } from '../app/place'
import { PartPic } from '../app/PartPic'
import { Rich, Text } from '../app/Rich'
import { project, run } from '../app/store'
import { splitRef, type Ref } from '../model/types'
import { PARTS } from '../parts'
import * as C from './controller'
import { type LessonState, NEXT_NAMES, STEP_NAMES } from './engine'
import { at, checking, earned, group, GROUP_NAMES, follows, lesson, place, plan, strict } from './state'
import { Hand } from '../live/Join'
import { Tick } from './LessonsPage'
import { whatIsAt } from './where'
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

/** The answer to copy by hand: the lines that are not in the code yet stand out. Nothing is ever typed for the student. */
function Show({ code }: { code: string }) {
  const [open, setOpen] = useState(false), box = useRef<HTMLPreElement>(null)
  useEffect(() => { const e = box.current, n = e?.querySelector<HTMLElement>('.new'); if (e && n) e.scrollTop = n.offsetTop - e.offsetTop - 44; e?.scrollIntoView({ block: 'nearest' }) }, [open])
  if (!open) return <div class="choices"><button type="button" class="btn" onClick={() => setOpen(true)}>Show me what to type</button></div>
  const have = project.value.code[0]?.text.split('\n').map(x => x.trim()) ?? []
  const lines = code.trimEnd().split('\n').map(text => { const i = have.indexOf(text.trim()); if (i >= 0) have.splice(i, 1); return { text, fresh: i < 0 && !!text.trim() } })
  return <><p>{lines.some(x => x.fresh) ? 'Type the marked lines into the code box. Then click Run.' : 'All lines are there. Take away what is not in this code, then click Run.'}</p>
    <pre class="eg whole" ref={box} tabIndex={0}>{lines.map((x, i) => <span key={i} class={x.fresh ? 'new' : ''}>{x.text || ' '}</span>)}</pre></>
}

function Next({ children }: { children: string }) {
  const b = useRef<HTMLButtonElement>(null)
  useEffect(() => { b.current?.focus({ preventScroll: true }); b.current?.scrollIntoView({ block: 'nearest' }) }, [])
  return <div class="choices"><button type="button" class="btn main" ref={b} data-next onClick={C.next}>{children}</button></div>
}
const nextName = (l: Lesson, s: LessonState) => { const n = l.steps[s.step + 1]; return !n ? 'Finish' : n.kind === 'build' && l.steps[s.step].kind === 'build' ? 'Next: more wires' : `Next: ${NEXT_NAMES[n.kind]}` }

function Choices({ of, s, row, lock }: { of: { choices: string[]; answer: number }; s: LessonState; row?: boolean; /** No more guessing for now */ lock?: boolean }) {
  return <div class={`choices${row && of.choices.every(c => c.length < 9) ? ' row' : ''}`} data-choices>{of.choices.map((c, i) =>
    <button type="button" key={i} class={`btn${s.ok && i === of.answer ? ' right' : s.picked === i ? ' wrong' : ''}`} aria-pressed={s.picked === i} disabled={lock || s.ok && s.picked !== i && i !== of.answer} onClick={() => C.pick(i)}><Rich>{c}</Rich></button>)}</div>
}

const pinName = (r: Ref) => {
  const [id, pin] = splitRef(r), def = PARTS[project.value.parts.find(p => p.id === id)?.type ?? ''], p = def?.pins.find(x => x.id === pin)
  return !def || !p ? pin : p.hole ? `Hole ${pin}` : isBoard(def.type) ? p.name : `${def.name}: ${p.name}`
}
const low = (s: string) => s.replace(/^Hole/, 'hole')
const up = (s: string) => s[0].toUpperCase() + s.slice(1)
/** One end of a wire: the part first, because that says why. The hole stands below it as an address. */
const WireEnd = ({ r }: { r: Ref }) => { const at = whatIsAt(project.value, r), n = pinName(r); return at ? <span>{up(at)}<small>{low(n)}</small></span> : <span>{n}</span> }
const said = (r: Ref) => { const at = whatIsAt(project.value, r), n = low(pinName(r)); return at ? <><b>{at}</b> ({n})</> : <b>{n}</b> }
const PartTile = ({ type }: { type: string }) => <span class="partpic"><PartPic type={type} /></span>

/** What a teacher says over the shoulder: the same move in smaller pieces. The student does it. */
function Coach({ t }: { t: Extract<Step, { kind: 'build' }>['tasks'][number] }) {
  if (t.wire) return <>Take your time. Click the place of the {said(t.wire[0])} once and let go. Then click the place of the {said(t.wire[1])}. The numbers 1 and 2 on the circuit show you where.</>
  if (t.part) return <>Take your time. Click the <b>{PARTS[t.part.type]?.name}</b> in the picture, where the ring is. Then click the place where it goes.</>
  return <>Take your time. Look for the ring on the page and click there.</>
}
function Build({ st }: { st: Extract<Step, { kind: 'build' }> }) {
  const done = C.tasks.value, now = done.indexOf(false), wrong = C.wrong.value, late = useLate(`${st.intro}${now}`)
  return <><Text>{st.intro}</Text>
    <ol class="tasks">{st.tasks.map((t, i) => <li key={i} class={done[i] ? 'did' : i === now ? 'cur' : ''}>
      <span class="box">{done[i] && <Tick />}</span>
      <div><Rich>{t.say}</Rich>{done[i] && <span class="sr"> Done</span>}
        {i === now && t.part && <PartTile type={t.part.type} />}
        {i === now && t.wire && <span class="ends"><WireEnd r={t.wire[0]} /><i /><WireEnd r={t.wire[1]} /></span>}
        {i === now && wrong && <div class="no" role="status" data-choices><p>The wire from <b>{low(pinName(wrong.from))}</b> to <b>{low(pinName(wrong.to))}</b> is in the wrong place. Remove it and try again.</p><button type="button" class="btn small" onClick={C.dropWrong}>Remove this wire</button></div>}
        {i === now && late && !wrong && <p class="hint coach" role="status"><Coach t={t} /></p>}</div>
    </li>)}</ol></>
}

function Hints({ hints, s }: { hints: readonly Hint[]; s: LessonState }) {
  // There is time to try a hint before the next one comes
  const ready = useLate(`${s.step} ${s.hints}`) || !s.hints
  return <>{hints.slice(0, s.hints).map((h, i) => <div class="hint" key={i} role={i === s.hints - 1 ? 'status' : undefined}><b>Hint {i + 1}</b> <Rich>{h.say}</Rich></div>)}
    {s.hints < 3 && (!ready ? <p class="quiet">Try this hint first. The next one comes in a moment.</p> : <div class="choices"><button type="button" class="btn" onClick={C.hint}>{s.hints ? 'Another hint' : 'Give me a hint'}</button></div>)}</>
}
const Verdict = ({ s }: { s: LessonState }) => checking.value || run.value === 'compiling' ? <p class="quiet">Testing your circuit...</p> : s.no ? <No>{s.no}</No> : null

/** Comes after the last hint had its time */
const Later = ({ children }: { children: ComponentChildren }) => useLate('last') ? <>{children}</> : null

/** What a beginner may type in a challenge, like a box of blocks */
const Pieces = ({ of, where }: { of: { code: string; does: string }[]; where?: string }) => <section class="pieces" aria-label="What you can type"><h4>What you can type</h4>
  <dl>{of.map(p => <div key={p.code}><dt><code>{p.code}</code></dt><dd><Rich>{p.does}</Rich></dd></div>)}</dl>
  <h4>Where to type</h4><p><Rich>{where ?? 'In the code box, inside `loop`, between its `{` and `}`.'}</Rich> Click at the end of a line and press Enter, then type the new line there.</p></section>

function Change({ st, s, l }: { st: Extract<Step, { kind: 'change' }>; s: LessonState; l: Lesson }) {
  const e = st.edits[s.edit], late = useLate(`${s.edit}`)
  if (s.ok) return <><Pass>{e.pass}</Pass><Next>{s.edit < st.edits.length - 1 ? 'Next: one more change' : nextName(l, s)}</Next></>
  return <><Text>{e.say}</Text>{e.example && <><p class="quiet">It looks like this:</p><pre class="eg" tabIndex={0}>{e.example}</pre></>}<Verdict s={s} />
    {late && <Show key={s.edit} code={e.answer} />}
    {st.edits.length > 1 && <p class="quiet">Change {s.edit + 1} of {st.edits.length}</p>}</>
}

function Read({ st, s, l }: { st: Extract<Step, { kind: 'read' }>; s: LessonState; l: Lesson }) {
  const p = st.parts[s.part], first = useRef<HTMLButtonElement>(null)
  useEffect(() => { if (s.part) first.current?.focus({ preventScroll: true }) }, [s.part])
  if (p) return <>{p.say.map((t, i) => <Text key={i}>{t}</Text>)}
    <div class="pair">{s.part > 0 && <button type="button" class="btn" onClick={() => C.morePart(-1)}>Back</button>}<button type="button" class="btn main" ref={first} onClick={() => C.morePart(1)}>{s.part < st.parts.length - 1 ? 'Next part' : 'I am ready'}</button></div>
    <p class="quiet">Part {s.part + 1} of {st.parts.length}</p></>
  const again = s.picked !== null && !s.ok
  return <><p>Quick question. <Rich>{st.quiz.ask}</Rich></p><Choices of={st.quiz} s={s} row lock={again} />
    {s.ok ? <><Pass>{st.quiz.right}</Pass><Next>{nextName(l, s)}</Next></> : <>{s.picked !== null && <No>{`${st.quiz.wrong}\n\n${again ? 'Read the lines again, then choose.' : 'Try another answer.'}`}</No>}
      <div class="choices"><button type="button" class={`btn${again ? ' main' : ''}`} onClick={() => C.morePart(again ? -st.parts.length : -1)}>Read the lines again</button></div></>}</>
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
  if (st.kind === 'build') return <><Build st={st} />{s.ok && <><Pass>{l.steps[s.step + 1]?.kind === 'build' ? 'These wires are right.' : 'The circuit is ready.'}</Pass><Next>{nextName(l, s)}</Next></>}</>
  if (st.kind === 'run' || st.kind === 'measure') {
    const q = st.kind === 'run' ? l.steps.find(x => x.kind === 'predict') : undefined, guess = q?.kind === 'predict' && s.guess !== null ? q : null
    return <>{st.kind === 'run' ? <Text>{running || s.ok ? st.then : st.say}</Text> : <>{!running && !s.ok && <p>Click <b>Run</b> so the numbers show again.</p>}<Text>{st.say}</Text></>}
      {!s.ok && running && guess && <p>You said: <b>{guess.choices[s.guess!]}</b></p>}
      {s.ok && <><Pass>{guess && s.guess === guess.answer ? `${st.pass}\n\nYou were right.` : st.pass}</Pass><Next>{nextName(l, s)}</Next></>}</>
  }
  if (st.kind === 'read') return <Read st={st} s={s} l={l} />
  if (st.kind === 'change') return <Change st={st} s={s} l={l} />
  if (st.kind === 'task') return <><Text>{st.say.replace(/\n+/g, '\n\n')}</Text>{s.ok ? <><Pass>{st.goal && !s.unsure ? 'Well done. Your circuit does what your teacher asked for.' : 'Well done.'}</Pass><End l={l} /></>
    : st.goal && !s.unsure ? <><p class="quiet">Click <b>Run</b> when you are ready. Banao tries your circuit out and tells you if it is right.</p><Verdict s={s} /></>
    : running ? <><p class="quiet">Finished? Then tell your teacher about it.</p><div class="choices"><button type="button" class="btn main" onClick={C.finishTask}>I have done this</button></div></>
      : <p class="quiet">When you are ready, click <b>Run</b> to see your work. After that you can say that you have done it.</p>}</>
  if (s.ok) return <><Pass>{st.pass}</Pass>{s.step < l.steps.length - 1 ? <Next>{nextName(l, s)}</Next> : <End l={l} />}</>
  return <><Text>{st.say}</Text>{!/click \*\*Run/i.test(st.say) && <p>Click <b>Run</b> to check your answer.</p>}<Verdict s={s} /><Hints hints={st.hints} s={s} />
    {s.hints >= 3 && C.answer.value !== null && <Later key={s.step}><Show code={C.answer.value} /></Later>}
    {st.kind === 'challenge' && <Pieces of={st.pieces} where={st.where} />}</>
}

/** After the last step: what to open next, right here */
function End({ l }: { l: Lesson }) {
  const all = strict.value && earned.value, after = follows(l), { of, ticks } = place(l), b = useRef<HTMLButtonElement>(null), title = plan.value?.title
  useEffect(() => { b.current?.focus({ preventScroll: true }); b.current?.scrollIntoView({ block: 'nearest' }) }, [])
  // After the organiser's last lesson there is one way on: the page that says so, with the certificate
  if (all) return <><Spark /><p class="complete" role="status"><b>{title ? `You finished ${title}` : 'You finished the workshop'}</b><span>{of === 1 ? 'Your lesson is done.' : of === 2 ? 'Both lessons are done.' : `All ${of} lessons are done.`}</span></p>
    <div class="choices"><button type="button" class="btn main" ref={b} data-next onClick={goLessons}>{plan.value?.plain ? 'See your lessons' : 'Get your certificate'}</button></div></>
  return <><Spark /><p class="complete" role="status"><b>{l.title} is complete</b><span>{ticks === of ? `That was the last one: all ${ticks} are done.` : `${ticks} of ${of} done here. ${of - ticks} to go.`}</span></p>
    <div class="choices">{after && <button type="button" class="btn main" ref={b} data-next onClick={() => goLesson(after.id)}>Next: {after.title}</button>}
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
  const kind = group(l), { n, of } = place(l), name = strict.value ? 'Lesson' : GROUP_NAMES[kind]
  return <><div class="crumb"><Back small to={plan.value ? 'Your lessons' : 'All lessons'} go={goLessons} /><span>{kind === 'challenges' && !strict.value ? name : `${name} ${n} of ${of}`}</span></div>
    <h2>{l.title}</h2>
    <ol class="steps">{l.steps.map((st, i) => {
      const cur = i === s.step, ok = s.passed[i], name = STEP_NAMES[st.kind]
      return <li key={i} ref={cur ? now : undefined} class={`${ok ? 'done' : ''}${cur ? ' now' : ''}${i <= s.reached ? '' : ' later'}`} aria-current={cur ? 'step' : undefined}>
        <span class="plug" aria-hidden="true">{ok ? <Tick /> : i + 1}</span>
        <h3>{!cur && i <= s.reached ? <button type="button" class="stepname" onClick={() => C.goTo(i)}>{name}</button> : name}{ok && <span class="sr"> (done)</span>}</h3>
        {cur && <div class="body">{s.ended ? <End l={l} /> : <Body l={l} s={s} />}
        </div>}
      </li> })}</ol>{!(s.ended || s.ok && s.step === l.steps.length - 1) && <Hand />}</>
}
