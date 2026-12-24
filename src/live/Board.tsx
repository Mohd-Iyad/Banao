// The organiser's view of a live class: who is here, where each one is, who needs help
import { useEffect, useRef, useState } from 'preact/hooks'
import type { Claim, Student } from '../../server/classes'
import { TopRow } from '../app/Back'
import { lessons } from '../lessons/state'
import { ownStub } from '../share/own'
import { LinkBox } from '../share/LinkBox'
import { ask, type Klass, why } from './ask'
import { Certificates } from './Certificates'
import { type Row, rows, type State } from './view'
import './live.css'

const EVERY = 5000
export const classLink = (id: string) => `${location.origin}${location.pathname}#c=${id}`
const ago = (n: number) => n < 1 ? 'less than a minute' : n === 1 ? '1 minute' : n < 100 ? `${n} minutes` : 'more than an hour'
const SAY: Record<State, (r: Row) => string> = {
  help: r => `On this step for ${ago(r.minutes)}`, stuck: r => `On this step for ${ago(r.minutes)}`, working: r => `On this step for ${ago(r.minutes)}`,
  choosing: () => 'Between lessons', away: r => `Not here for ${ago(r.minutes)}`, done: () => 'Finished everything',
}
const NAME: Record<State, string> = { help: 'Needs help', stuck: 'Maybe stuck', working: 'Working', choosing: 'Working', away: 'Away', done: 'Finished' }

export function Board({ of, token, back, ended, closed, certs }: { of: Klass; token: string; /** Turns certificates on or off. Gives back what went wrong. */ certs: (on: boolean) => Promise<string | null>; back: () => void; ended: () => void; closed: () => void }) {
  const [list, setList] = useState<Student[] | null>(null), [now, setNow] = useState(0), [no, setNo] = useState(''), [sure, setSure] = useState(''), [cert, setCert] = useState<{ hold: boolean; own: boolean; claims: Record<string, Claim> }>({ hold: false, own: false, claims: {} }), changed = useRef(0), top = useRef<HTMLDivElement>(null)
  useEffect(() => {
    top.current?.closest('.page')?.scrollTo(0, 0)
    let on = true, timer = 0
    const look = async () => {
      const began = Date.now(), r = document.hidden ? null : await ask('watch', { token, id: of.id }); if (!on) return
      if (r?.ok) { setList(r.students); setNow(r.now); if (changed.current < began) setCert({ hold: r.hold, own: r.own, claims: r.claims }); setNo('') } else if (r?.error === 'closed') return closed(); else if (r?.error === 'gone') return ended(); else if (r) setNo(why(r.error))
      timer = window.setTimeout(look, EVERY)
    }
    void look(); return () => { on = false; clearTimeout(timer) }
  }, [of.id])
  const all = rows(list ?? [], of.plan.ids, now), count = (...s: State[]) => all.filter(r => s.includes(r.state)).length, lessonOf = (id: string | null) => { const c = of.plan.own?.find(c => c.id === id); return c ? ownStub(c) : lessons.value.find(l => l.id === id) }
  const remove = async (id: string) => { setSure(''); const r = await ask('remove', { token, id: of.id, student: id }); if (r.ok) setList(l => l && l.filter(s => s.id !== id)); else setNo(why(r.error)) }
  const end = async () => { const r = await ask('end', { token, id: of.id }); if (r.ok || r.error === 'gone') ended(); else { setSure(''); setNo(why(r.error)) } }
  return <main class="org live" ref={top}>
    <TopRow to="Back to planning" go={back} />
    <div class="org-head"><div><h2>{of.plan.title || 'Your class'}</h2><p>Live class. This page renews itself every few seconds.</p></div></div>
    <section class="live-link"><h3>Link for your students</h3><LinkBox link={classLink(of.id)} name="Link of the class" /></section>
    <section class="live-code"><h3>Or tell them the code</h3><p><b class="klass-code">{of.id}</b><span>They open Banao, click <b>Let's build</b>, then <b>Join a class</b>, and type it.</span></p></section>
    {no && <p class="live-no" role="alert">{no}</p>}
    {all.length > 0 && <ul class="live-sum" role="status"><li><b>{all.length}</b> joined</li><li class={count('help') ? 'help' : ''}><b>{count('help')}</b> {count('help') === 1 ? 'needs' : 'need'} help</li><li class={count('stuck') ? 'stuck' : ''}><b>{count('stuck')}</b> maybe stuck</li><li><b>{count('done')}</b> finished</li></ul>}
    {!list ? !no && <p>Looking who is here...</p> : !all.length ? <section class="live-none"><h3>Nobody has joined yet</h3><p>Give your students the link or the code. They type their first name, and then they show up here.</p></section>
      : <div class="live-box"><table><thead><tr><th>Student</th><th>Lesson and step</th><th>Lessons done</th><th>How it goes</th><th><span class="sr">Remove</span></th></tr></thead>
        <tbody>{all.map(r => { const l = lessonOf(r.lesson); return <tr key={r.id} class={r.state}>
          <th scope="row">{r.name}</th>
          <td>{l && r.state !== 'choosing' && r.state !== 'done' ? <><b>{l.title}</b><small>Step {r.step} of {r.of}</small></> : <small>{r.state === 'done' ? 'All lessons done' : 'On the list of lessons'}</small>}</td>
          <td><span class="live-ticks" role="img" aria-label={`${r.ticks} of ${of.plan.ids.length}`}>{of.plan.ids.length <= 12 && of.plan.ids.map(i => <i key={i} class={r.done.includes(i) ? 'on' : ''} title={lessonOf(i)?.title} />)}</span><small>{r.ticks} of {of.plan.ids.length}</small></td>
          <td><span class="live-state">{NAME[r.state]}</span><small>{SAY[r.state](r)}</small></td>
          <td>{sure === r.id ? <span class="live-sure"><button type="button" class="btn small" onClick={() => remove(r.id)}>Yes, remove</button><button type="button" class="link" onClick={() => setSure('')}>No</button></span>
            : <button type="button" class="link" aria-label={`Remove ${r.name}`} onClick={() => setSure(r.id)}>Remove</button>}</td></tr> })}</tbody></table></div>}
    {list && <Certificates of={of} token={token} turn={certs} all={all} {...cert} change={c => { changed.current = Date.now() + 1500; setCert(was => ({ ...was, ...c, claims: { ...was.claims, ...c.claims } })) }} />}
    <section class="live-end">{sure === 'end' ? <><p>End the class for everybody? The names, the progress, the emails and the numbers are deleted. For 60 days the link still opens the lessons, for learning alone, and certificates you have given stay open.</p><button type="button" class="btn main" onClick={end}>Yes, end the class</button> <button type="button" class="btn" onClick={() => setSure('')}>Keep it open</button></>
      : <><button type="button" class="btn" onClick={() => setSure('end')}>End the class</button><p>Otherwise it ends by itself on {new Date(of.ends).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}, and everything about your students is deleted.</p></>}</section>
  </main>
}
