// For teachers and organisers: choose lessons on the left, get the link and the papers on the right
import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { TopRow } from '../app/Back'
import { goLessons, who, wayBack } from '../app/place'
import { type Group, group, GROUP_NAMES, lessons as all, plan } from '../lessons/state'
import Prepare from '../save/Prepare'
import { LinkBox } from '../share/LinkBox'
import { groupLink, LONG, type Plan, planLink } from '../share/link'
import { chosenOnly, isOwn, ownStub, samePlan } from '../share/own'
import { ownLesson } from '../lessons/own'
import { OwnCircuits } from './OwnCircuits'
import { ask, type Klass, why } from '../live/ask'
import { Board } from '../live/Board'
import { allowed, endsAt, lock, token, watchSession } from './access'
import { Gate } from './Gate'
import { clock } from '../save/words'
import { dateOf, loadDraft, long, minutes, saveDraft, schedule, SETS, timeOf, total } from './plan'
import { type Kind, Sheet } from './Sheets'
import '../save/save.css'
import './organise.css'

const ORDER: Group[] = ['lessons', 'challenges', 'motors', 'screens', 'engineer']
const NAMES: Record<Group, string> = { ...GROUP_NAMES, lessons: 'First lessons', challenges: 'Challenges' }
/** A ready-made set says nothing about the teacher's own circuits */
const same = (a: string[], all: string[]) => { const b = all.filter(i => !isOwn(i)); return a.length === b.length && a.every(x => b.includes(x)) }

/** A sheet or a class that is open on top of the plan */
const subNow = () => (history.state as { sub?: string } | null)?.sub ?? null

export function Organise() {
  useEffect(watchSession, [])
  return allowed.value ? <Planner /> : <Gate />
}

function Planner() {
  const list = useMemo(() => ORDER.flatMap(g => all.value.filter(l => group(l) === g).sort((a, b) => a.n - b.n)), [all.value])
  const [p, setP] = useState<Plan>(() => loadDraft(list.map(l => l.id))), [sub, setSub] = useState(subNow), [mine, setMine] = useState<string[] | null>(null), [prepare, setPrepare] = useState(false)
  const top = useRef<HTMLDivElement>(null), own = p.own ?? [], chosen = [...list.filter(l => p.ids.includes(l.id)), ...own.filter(c => p.ids.includes(c.id)).map(c => ownLesson(c) ?? ownStub(c))], slots = schedule(chosen, p.plain)
  const change = (c: Partial<Plan>) => { const next = { ...p, ...c }; next.ids = [...list, ...next.own ?? []].filter(l => next.ids.includes(l.id)).map(l => l.id); setP(next); saveDraft(next) }
  const pick = (ids: string[], on: boolean) => change({ ids: on ? [...p.ids, ...ids] : p.ids.filter(x => !ids.includes(x)) })
  const height = useRef(0), sheet = sub?.startsWith('sheet:') ? sub.slice(6) as Kind : null, shown = sub?.startsWith('class:') ? sub.slice(6) : null
  // A sheet and a class are steps of their own, so the browser's Back button and a reload keep to them
  const open = (s: string) => { height.current = document.querySelector('.page')?.scrollTop ?? 0; history.pushState({ ...history.state, sub: s }, ''); setSub(s) }, back = () => history.back()
  useEffect(() => { const look = () => setSub(subNow()); addEventListener('popstate', look); return () => removeEventListener('popstate', look) }, [])
  useEffect(() => { document.querySelector('.page')?.scrollTo(0, sub ? 0 : height.current) }, [sub])
  /** A ready-made set takes the place of lessons that were picked by hand. They can be put back. */
  const picked = p.ids.filter(i => !isOwn(i)), mineToo = p.ids.filter(isOwn)
  const take = (ids: string[]) => { if (picked.length && !SETS.some(s => same(s.ids, picked))) setMine(picked); change({ ids: [...ids, ...mineToo] }) }
  // Own circuits have to be packed first. Until then there is no link to copy.
  const [packed, setPacked] = useState<{ p: Plan; link: string } | null>(null), link = !mineToo.length ? planLink(p) : packed?.p === p ? packed.link : ''
  useEffect(() => { let on = true; if (mineToo.length) void groupLink(p).then(link => { if (on) setPacked({ p, link }) }, () => {}); return () => { on = false } }, [p])
  const key = token(), [classes, setClasses] = useState<Klass[]>([]), [no, setNo] = useState(''), [busy, setBusy] = useState(false)
  useEffect(() => { if (key) void ask('classes', { token: key }).then(r => { if (r.ok) { setClasses(r.classes); const s = subNow(); if (s?.startsWith('class:') && !r.classes.some(c => c.id === s.slice(6))) { history.replaceState({ ...history.state, sub: undefined }, ''); setSub(null) } } else if (r.error === 'closed') lock() }) }, [])
  const put = (k: Klass) => setClasses(all => [...all.filter(c => c.id !== k.id), k]), failed = (error: string) => { if (error === 'closed') lock(); else setNo(why(error)) }
  const start = async () => { setBusy(true); setNo(''); const r = await ask('create', { token: key, plan: chosenOnly(p) }); setBusy(false); if (r.ok) { put(r); open(`class:${r.id}`) } else failed(r.error) }
  const update = async (id: string) => { setBusy(true); setNo(''); const r = await ask('change', { token: key, id, plan: chosenOnly(p) }); setBusy(false); if (r.ok) put({ id, plan: r.plan, ends: r.ends }); else failed(r.error) }
  const board = classes.find(c => c.id === shown)
  if (board && key) return <Board of={board} token={key} back={back} closed={lock} certs={async on => { const { plain: _, ...rest } = board.plan, same = samePlan(board.plan, p), r = await ask('change', { token: key, id: board.id, plan: on ? rest : { ...rest, plain: true } }); if (!r.ok) return r.error; put({ id: board.id, plan: r.plan, ends: r.ends }); if (same) change({ plain: on ? undefined : true }); return null }} ended={() => { back(); setClasses(all => all.filter(c => c.id !== board.id)) }} />
  if (sheet) return <div ref={top}><Sheet kind={sheet} p={p} lessons={chosen} link={link} back={back} /></div>
  const try_ = () => { plan.value = chosenOnly(p); who.value = 'workshop'; goLessons() }
  const when = (date: string, time: string) => change({ when: date + (time && `T${time}`) })
  return <main class="org" ref={top}>
    <TopRow {...wayBack('organise')}><small>Open until {clock(endsAt())}</small><button type="button" class="btn" onClick={lock}>Lock this page</button></TopRow>
    <div class="org-head"><div><p class="pro-tag"><b>Banao Pro</b> Early access</p><h2>Plan a workshop or a class</h2><p>Choose the lessons, then send one link to your group. Your students need no account.</p></div></div>
    <div class="org-cols">
      <section class="org-pick" aria-label="Choose the lessons"><h3>1. Choose the lessons</h3>
        <div class="org-sets">{SETS.map(s => <button type="button" key={s.name} aria-pressed={same(s.ids, p.ids)} onClick={() => take(s.ids)}><b>{s.name}</b><span>{s.about}</span></button>)}</div>
        <OwnCircuits own={own} ids={p.ids} change={(own, on) => change({ own: own.length ? own : undefined, ids: [...picked, ...on] })} />
        {ORDER.map(g => { const of = list.filter(l => group(l) === g), ids = of.map(l => l.id), full = ids.every(i => p.ids.includes(i)); return of.length > 0 && <fieldset key={g}>
          <legend>{NAMES[g]}</legend><button type="button" class="link" aria-label={`${full ? 'Remove' : 'Choose'} all: ${NAMES[g]}`} onClick={() => pick(ids, !full)}>{full ? 'Remove all' : 'Choose all'}</button>
          {of.map(l => <label key={l.id} class="org-row"><input type="checkbox" checked={p.ids.includes(l.id)} onChange={e => { setMine(null); pick([l.id], e.currentTarget.checked) }} />
            <span><b>{l.kind === 'lesson' ? `${l.n}. ` : ''}{l.title}</b><small>{l.about}</small></span><em>{minutes(l)} min</em></label>)}</fieldset> })}
      </section>
      <aside class="org-plan"><h3>2. Your workshop</h3>
        <label class="org-field"><b>Name</b><input value={p.title} maxLength={80} placeholder="For example: Robotics day" onInput={e => change({ title: e.currentTarget.value })} /></label>
        <div class="org-two"><label class="org-field"><b>Date</b><input type="date" value={dateOf(p.when)} onInput={e => when(e.currentTarget.value, timeOf(p.when))} /></label>
          <label class="org-field"><b>Start</b><input type="time" value={timeOf(p.when)} onInput={e => when(dateOf(p.when), e.currentTarget.value)} /></label></div>
        <label class="org-field"><b>Place</b><input value={p.where} maxLength={80} placeholder="For example: Computer room 2" onInput={e => change({ where: e.currentTarget.value })} /></label>
        <p class="org-sum" role="status">{chosen.length ? <><b>{chosen.length} chosen, about {long(total(slots))}</b><span>With a welcome, short breaks and an end. Beginners often need longer.</span>{mine && <button type="button" class="link" onClick={() => { change({ ids: [...mine, ...mineToo] }); setMine(null) }}>Put my own choice back</button>}</> : <><b>Nothing chosen yet</b><span>Tick lessons on the left, or start with a ready-made set.</span></>}</p>
        <label class="org-certs"><input type="checkbox" checked={!p.plain} onChange={e => change({ plain: e.currentTarget.checked ? undefined : true })} /><span><b>Give certificates at the end</b><small>{p.plain ? 'No certificates. Good for an ordinary lesson at school.' : 'Everybody who finishes all the lessons gets one.'}</small></span></label>
        <h3>3. Give it to your group</h3>
        {chosen.length ? <><LinkBox link={link} name="Link for your group" />{link.length > LONG && <p class="org-long">This link is long, because your own circuits are inside it, and some chat apps cut long links. {key ? 'The link of a live class is short.' : 'Send it by email, or choose fewer circuits.'}</p>}<p class="org-say">{key ? 'With this link students work by themselves, and you do not see them. ' : ''}Students who open it see only these lessons, in this order. Every step has to be done: nothing can be skipped or filled in. <button type="button" class="link" onClick={try_}>See what they see</button></p></>
          : <p class="org-say">The link appears here when you have chosen a lesson.</p>}
        {key && <div class="org-live"><h4>Live class</h4>
          {classes.map(c => { const now = samePlan(c.plan, p); return <div key={c.id}><p><b>{c.plan.title || 'Class without a name'}</b> is open. {now ? 'Your students have these lessons.' : 'Its lessons differ from your choice here.'}</p>
            <button type="button" class="btn main" onClick={() => open(`class:${c.id}`)}>See the students</button>{!now && chosen.length > 0 && <button type="button" class="btn" disabled={busy} onClick={() => update(c.id)}>Send my changes</button>}</div> })}
          {!classes.length && <p>See where each student is and who needs help. A live class has its own link, and your changes reach everybody.</p>}
          <button type="button" class={`btn${classes.length ? '' : ' main'}`} disabled={busy || !chosen.length} onClick={start}>{classes.length ? 'Start another class' : 'Start a live class'}</button>
          {no && <p class="live-no" role="alert">{no}</p>}</div>}
        <h3>4. Print</h3>
        <div class="org-print">{([['plan', 'Plan for the day'], ['answers', 'Answers for helpers'], ['certificates', 'Blank certificate']] as const).filter(([k]) => !(p.plain && k === 'certificates')).map(([k, name]) => <button type="button" class="btn" key={k} disabled={!chosen.length} onClick={() => open(`sheet:${k}`)}>{name}</button>)}</div>
        <h3>5. Slow internet?</h3>
        <p class="org-say">Keep all of Banao on a computer, so that it works in a room without internet. Do this once on each one.</p>
        <button type="button" class="btn" onClick={() => setPrepare(true)}>Prepare this computer</button>
      </aside>
    </div>
    {prepare && <Prepare close={() => setPrepare(false)} />}
  </main>
}
