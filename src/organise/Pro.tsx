// What Banao Pro will be, told by a small copy of the real class page: somebody needs help, gets it, finishes, and has a certificate
import { useEffect, useState } from 'preact/hooks'
import { Logo } from '../app/Logo'
import { PartPic } from '../app/PartPic'

const TELL = 'mailto:mohdiyad26@gmail.com?subject=' + encodeURIComponent('Tell me when Banao Pro is ready') + '&body=' + encodeURIComponent('Hello Mohd Iyad,\n\nplease tell me when Banao Pro is ready.\n\nI teach (school, club or group): \nAbout how many students: \n')
type Row = [ticks: number, say: string, state: string]
const MORE: [string, string][] = [
  ['Classes for the whole term', 'Students stop today and go on next week, on any computer.'],
  ['See what a student sees', 'Open their circuit from your own desk and point at the mistake.'],
  ['Make your own lessons', 'Write a challenge for your group. Banao checks the answers.'],
  ['A report after each class', 'Who finished, and which step was hard for everybody.'],
  ['Your school on the page', 'Your name, logo and colours for students and certificates.'],
  ['Teach together', 'Several helpers look after one class at the same time.'],
]
const NAMES = ['Asha', 'Kabir', 'Meera', 'Zoya'], WORK: Row = [2, 'Working', '']
const SCENES: Row[][] = [
  [[4, 'Finished', 'done'], WORK, [1, 'Needs help', 'help'], [1, 'Working', '']],
  [[4, 'Finished', 'done'], WORK, [2, 'Working', ''], [2, 'Working', '']],
  [[4, 'Finished', 'done'], [2, 'Maybe stuck', 'stuck'], [3, 'Working', ''], [2, 'Working', '']],
  [[4, 'Finished', 'done'], [2, 'Needs help', 'help'], [4, 'Finished', 'done'], [3, 'Working', '']],
]
const LAST = SCENES.length - 1
export function Pro() {
  const [n, setN] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches ? LAST : 0)
  // Plays once, and then rests
  useEffect(() => { if (n === LAST) return; const t = setTimeout(() => setN(n + 1), n ? 1300 : 2200); return () => clearTimeout(t) }, [n])
  return <section class="pro" aria-labelledby="pro-name">
    <div class="pro-say">
      <p class="pro-top"><b id="pro-name">Banao Pro</b><span>Coming soon</span></p>
      <h3>See who needs you, before they raise a hand</h3>
      <ul><li><b>The whole class on one page.</b> Every student, every step, live.</li><li><b>One link and they are in.</b> No accounts, nothing to install.</li><li><b>Certificates that give themselves.</b> With your own design and each student's name.</li><li><b>Your day is ready to print.</b> The plan with times, and all the answers.</li></ul>
      <a class="btn" href={TELL}>Tell me when it is ready</a>
      <small>Not released yet. The button opens an email to mohdiyad26@gmail.com.</small>
    </div>
    <figure><div class="pro-see" aria-hidden="true">
      <svg class="pro-wire" viewBox="0 0 520 380" preserveAspectRatio="none" fill="none"><path d="M-20 330C60 380 40 250 130 300S300 400 380 330S500 330 540 250" /></svg>
      <div class="pro-page"><p class="pro-bar"><b>Robotics day</b><em>4 joined</em></p>{SCENES[n].map(([ticks, say, state], i) => <p key={NAMES[i]} class={state}><b>{NAMES[i]}</b><span>{[0, 1, 2, 3].map(t => <i key={t} class={t < ticks ? 'on' : ''} />)}</span><em>{say}</em></p>)}</div>
      <div class={`pro-cert${n === LAST ? ' in' : ''}`}><Logo /><b>Certificate</b><i>Meera</i><span><PartPic type="led" /><PartPic type="uno" /><PartPic type="servo" /></span></div></div>
      <figcaption>The live class page and a certificate, with an example class</figcaption></figure>
    <div class="pro-more"><h4>Also planned for Pro</h4><dl>{MORE.map(([name, say]) => <div key={name}><dt>{name}</dt><dd>{say}</dd></div>)}</dl><p>These are plans. Tell us in your email which one you need most, and we start with that.</p></div>
  </section>
}
