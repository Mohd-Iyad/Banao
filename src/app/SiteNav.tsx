// The right side of the top bar on every page outside the simulator: the pages, and a menu with everything about Banao itself.
// It knows nothing of the simulator, so the page of a certificate can use it too.
import type { ComponentChildren } from 'preact'
import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import Versions from './Versions'

export type Place = 'lessons' | 'bench' | 'join' | 'plan' | 'credits'
export const PAGES: [Place, string][] = [['lessons', 'Lessons'], ['bench', 'Workbench'], ['join', 'Join a class'], ['plan', 'Plan a workshop']]
type Box = 'about' | 'contact' | 'questions' | 'news'
const MAIL = 'mohdiyad26@gmail.com'

/** `names`: another name for a page, or null to leave it out */
export function SiteNav({ here, names = {}, go }: { here?: Place; names?: Partial<Record<Place, string | null>>; go: (to: Place) => void }) {
  const [open, setOpen] = useState(false), [box, setBox] = useState<Box | null>(null), button = useRef<HTMLButtonElement>(null), menu = useRef<HTMLDivElement>(null), all = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (!open) return
    items()[0]?.focus()
    const away = (e: PointerEvent) => { if (!all.current!.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', away, true); return () => document.removeEventListener('pointerdown', away, true)
  }, [open])
  /** On wide windows the pages stand in the bar and not in the menu */
  const items = () => [...menu.current!.querySelectorAll<HTMLElement>('[role=menuitem]')].filter(e => e.offsetParent)
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'Tab') return setOpen(false)
    const of = items(), i = of.indexOf(document.activeElement as HTMLElement), n = of.length
    const to = e.key === 'ArrowDown' ? (i + 1) % n : e.key === 'ArrowUp' ? (i + n - 1) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1
    if (to < 0 && e.key !== 'Escape') return
    e.preventDefault(); e.stopPropagation()
    if (to >= 0) of[to].focus(); else { setOpen(false); button.current!.focus() }
  }
  const pages = PAGES.flatMap(([id, name]) => names[id] === null ? [] : [[id, names[id] ?? name] as const])
  // The focus goes back to the button first, so that a window gives it back there when it closes
  const item = (name: string, about: string, act: () => void) => <button type="button" role="menuitem" tabIndex={-1} onClick={() => { button.current!.focus(); setOpen(false); act() }}><b>{name}</b><small>{about}</small></button>
  const close = () => setBox(null)
  return <nav class="nav" aria-label="Banao">
    {pages.map(([id, name]) => <button type="button" class="nav-page" key={id} aria-current={id === here ? 'page' : undefined} onClick={() => go(id)}>{name}</button>)}
    <div class="nav-menu" ref={all}>
      <button type="button" ref={button} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)} onKeyDown={e => { if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true) } }}><svg viewBox="0 0 18 14" width="18" height="14" aria-hidden="true"><path d="M1.500 2h15M1.500 7h15M1.500 12h15" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" /></svg>Menu</button>
      {open && <div class="nav-pop" role="menu" aria-label="Menu" ref={menu} onKeyDown={keys}>
        <div class="nav-slim">{pages.map(([id, name]) => <button type="button" role="menuitem" tabIndex={-1} key={id} aria-current={id === here ? 'page' : undefined} onClick={() => { setOpen(false); go(id) }}><b>{name}</b></button>)}<hr /></div>
        {item('About us', 'What Banao is and who makes it', () => setBox('about'))}
        {item('Contact us', 'Ask something or report a problem', () => setBox('contact'))}
        {item('Common questions', 'Cost, saving, phones, real boards', () => setBox('questions'))}
        <hr />
        {item("What's new", 'What changed in each version', () => setBox('news'))}
        {here !== 'credits' && item('Credits and licences', 'The work of others inside Banao', () => go('credits'))}
      </div>}
    </div>
    {box === 'news' && <Versions close={close} />}
    {box === 'about' && <Info title="About us" close={close}>
      <p>Banao is a circuit simulator that runs in your browser. You wire a circuit, write real code and see what happens. Nothing can break, and nothing has to be bought.</p>
      <section><h3>Who it is for</h3><p>Everyone who wants to learn or teach electronics, IoT and robotics: students, teachers, hobby builders, and people who run workshops.</p></section>
      <section><h3>Who makes it</h3><p>Designed and developed by Mohd Iyad, assisted by Salsabeel K.</p></section>
      <section><h3>Free and open</h3><p>All lessons and the workbench are free. Everyone can read, use and change the <a href="https://github.com/Mohd-Iyad/Banao" target="_blank" rel="noopener noreferrer">source code<span class="sr">, opens in a new tab</span></a>.</p></section>
    </Info>}
    {box === 'contact' && <Contact close={close} />}
    {box === 'questions' && <Info title="Common questions" close={close}>
      {QUESTIONS.map(([q, a]) => <section key={q}><h3>{q}</h3><p>{a}</p></section>)}
    </Info>}
  </nav>
}
const QUESTIONS = [
  ['Does it cost anything?', 'No. All lessons and the workbench are free, and you need no account. Banao Pro, for people who lead a group, is not released yet.'],
  ['Do I need a real Arduino board?', 'No. The board, the parts and the code all work on the screen.'],
  ['Can I use my code on a real board?', 'Yes. In the workbench, open File, click Export project and choose Arduino code. Extras, Build it for real, shows how to wire it.'],
  ['Where is my work saved?', 'In this browser, on this computer. To take it with you, open File, click Export project and save the Banao file.'],
  ['Why are my ticks gone?', 'The ticks on lessons stay until you close the tab. A new tab starts without them.'],
  ['Does it work on a phone?', 'Only certificates open on a phone. To build circuits you need a computer.'],
]
function Info({ title, close, children }: { title: string; close: () => void; children: ComponentChildren }) {
  const box = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => { const d = box.current!; d.showModal(); return () => d.close() }, [])
  return <dialog ref={box} class="versions info" aria-label={title} onClose={close} onClick={e => { if (e.target === box.current) box.current!.close() }}><div>
    <div class="top"><h2>{title}</h2><button type="button" class="btn small" onClick={() => box.current!.close()}>Close</button></div>{children}</div></dialog>
}
function Contact({ close }: { close: () => void }) {
  const [say, setSay] = useState(''), address = useRef<HTMLElement>(null)
  // Many school computers have no mail program, so the address can also be copied
  const copy = async () => { try { await navigator.clipboard.writeText(MAIL); setSay('Copied') } catch { getSelection()?.selectAllChildren(address.current!); setSay('Press Ctrl+C to copy it') } }
  return <Info title="Contact us" close={close}>
    <p>Write to us by email.</p>
    <div class="info-mail"><b ref={address}>{MAIL}</b><div><a class="btn main" href={`mailto:${MAIL}?subject=Banao`}>Write an email</a><button type="button" class="btn" onClick={copy}>Copy the address</button><span role="status">{say}</span></div></div>
    <section><h3>Something does not work?</h3><p>Tell us what you clicked and what happened. A picture of the screen helps a lot.</p></section>
    <section><h3>You lead a class or a workshop?</h3><p>Ask us for an organiser code to try Banao Pro before it is released.</p></section>
  </Info>
}
