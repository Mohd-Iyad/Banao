// The pages an organiser prints: the plan for the day, the answers for helpers, and certificates to write names on
import { Back } from '../app/Back'
import type { ComponentChildren } from 'preact'
import { Rich, Text } from '../app/Rich'
import type { Lesson, Step } from '../lessons/types'
import type { Plan } from '../share/link'
import { isOwn } from '../share/own'
import { Certificate } from './Certificate'
import { clockAt, dateOf, long, newLines, schedule, timeOf, total, whenText } from './plan'

export type Kind = 'plan' | 'answers' | 'certificates'
const Box = ({ children }: { children: ComponentChildren }) => <li><label><input type="checkbox" /><span>{children}</span></label></li>
const Lines = ({ before, after }: { before: string; after: string }) => {
  const lines = newLines(before, after)
  return lines.length ? <pre class="sheet-code">{lines.map(l => <div key={l.n}><i>{l.n}</i>{l.text.replace(/\t/g, '  ')}</div>)}</pre> : null
}

function PlanSheet({ p, lessons, link }: { p: Plan; lessons: Lesson[]; link: string }) {
  const slots = schedule(lessons, p.plain)
  return <>
    <h2>{p.title || 'Workshop plan'}</h2>
    <p class="sheet-sub">{[whenText(p.when), p.where, `about ${long(total(slots))}`].filter(Boolean).join(' | ')}</p>
    <section><h3>The day before</h3><ul class="sheet-checks">
      <Box>Every student, or pair of students, has a laptop or a computer with a mouse. Banao does not work on phones.</Box>
      <Box>Open Banao once in Chrome, Edge or Firefox on one of these computers and {lessons[0] && isOwn(lessons[0].id) ? `run ${lessons[0].title}` : `run lesson ${lessons[0]?.kind === 'lesson' ? lessons[0].n : 1}`}.</Box>
      <Box>Slow internet in the room? Use <b>Prepare this computer</b> on the organiser page on each one.</Box>
      <Box>Send the link to everybody, or put it on the desktop of each computer.</Box>
      <Box>Print the answers for each helper. One helper for about ten students works well.</Box></ul></section>
    <section><h3>The day</h3>
      <table class="sheet-table"><thead><tr><th>{timeOf(p.when) ? 'Time' : 'From the start'}</th><th>What</th><th>What they learn</th></tr></thead>
        <tbody>{slots.map(s => <tr key={s.at} class={s.lesson ? '' : 'pause'}><td>{clockAt(p.when, s.at)}</td><td><b>{s.what}</b>{s.lesson && <small>{s.lesson.about}</small>}</td>
          <td>{s.lesson ? s.lesson.teaches.length ? s.lesson.teaches.join(', ') : s.lesson.kind === 'challenge' ? 'Using what they know, without steps' : isOwn(s.lesson.id) ? 'Your own circuit' : 'Finding out how it works' : `${s.minutes} minutes`}</td></tr>)}</tbody></table>
      <p class="sheet-note">The times are estimates. Beginners often need longer, and quick students can go on with the other lessons.</p></section>
    <section><h3>When somebody is stuck</h3><ul>
      <li>Ask "What did you expect? What do you see?" before you help.</li>
      <li>Let them click <b>Give me a hint</b>. There are three, and the last one is the answer.</li>
      <li>Do not take the mouse. Point at the screen.</li></ul></section>
    <section class="sheet-link"><h3>The link</h3><p>{link}</p></section>
  </>
}

function answers(l: Lesson): ComponentChildren[] {
  let code = l.start.code[0]?.text ?? ''
  const row = (what: string, body: ComponentChildren) => <div class="sheet-a" key={what}><dt>{what}</dt><dd>{body}</dd></div>
  const one = (s: Step): ComponentChildren => {
    switch (s.kind) {
      case 'predict': return row('Predict', <p><Rich>{`${s.choices[s.answer]}. ${s.why}`}</Rich></p>)
      case 'read': return row('Question', <p><Rich>{`${s.quiz.ask} **${s.quiz.choices[s.quiz.answer]}**`}</Rich></p>)
      case 'fix': { const a = row('Find the fault', <><p><Rich>{s.hints[2].say}</Rich></p>{s.answer.code && s.broken.code && <Lines before={s.broken.code} after={s.answer.code} />}</>); return a }
      case 'change': return row('Change it', s.edits.map(e => { const a = <div key={e.say}><Text>{e.say}</Text><Lines before={code} after={e.answer} /></div>; code = e.answer; return a }))
      case 'challenge': return row('Challenge', <><Text>{s.say}</Text><p><b>One way to do it.</b> New or changed lines:</p><Lines before={code} after={s.answer.code} /></>)
      case 'build': return isOwn(l.id) ? row('Wires', <ul>{s.tasks.map(t => <li key={t.say}><Rich>{t.say}</Rich></li>)}</ul>) : null
      case 'task': return row('Your task', <><Text>{s.say.replace(/\n+/g, '\n\n')}</Text>{s.goal && <><p><b>Banao checks this.</b> One way to do it. New or changed lines:</p><Lines before={code} after={s.goal.project.code[0]?.text ?? ''} /></>}</>)
      default: return null
    }
  }
  return l.steps.map(one)
}
function AnswerSheet({ p, lessons }: { p: Plan; lessons: Lesson[] }) {
  return <><h2>Answers for helpers</h2><p class="sheet-sub">{p.title ? `${p.title} | ` : ''}Keep this away from the students. The numbers beside the code are line numbers.</p>
    {lessons.map(l => <section key={l.id} class="sheet-lesson"><h3>{isOwn(l.id) ? 'Your own circuit: ' : l.kind === 'lesson' ? `Lesson ${l.n}: ` : 'Challenge: '}{l.title}</h3><dl>{answers(l)}</dl></section>)}</>
}

export function Sheet({ kind, p, lessons, link, back }: { kind: Kind; p: Plan; lessons: Lesson[]; link: string; back: () => void }) {
  return <div class={`sheet${kind === 'certificates' ? ' certpage' : ''}`}>
    <div class="sheet-bar"><Back to="Back to the plan" go={back} /><button type="button" class="btn main" onClick={() => print()}>Print or save as PDF</button></div>
    {kind === 'plan' ? <PlanSheet p={p} lessons={lessons} link={link} /> : kind === 'answers' ? <AnswerSheet p={p} lessons={lessons} />
      : <><p class="cert-tip">Print one for each student and write the names by hand. In a live class Banao writes the names and gives each student a link.</p>
        <Certificate name="" title={p.title} lessons={lessons} date={dateOf(p.when) ? whenText(dateOf(p.when)).replace(/^\w+,? /, '') : ''} /></>}
  </div>
}
