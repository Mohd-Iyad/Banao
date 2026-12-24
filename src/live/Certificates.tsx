// The organiser's side of certificates: who gets one, the message to send, and how the certificate looks
import { useEffect, useRef, useState } from 'preact/hooks'
import type { Claim, Paper, Place } from '../../server/classes'
import { lessons } from '../lessons/state'
import { ownStub } from '../share/own'
import { Certificate, OwnCertificate, today } from '../organise/Certificate'
import { useCopy } from '../share/copy'
import { ask, type Klass, why } from './ask'
import { EachOwn } from './EachOwn'
import { certLink, chatLink, FIRST, fill, lastDay, mailLink } from './message'
import { shrink } from './picture'
import type { Row } from './view'

const KEY = 'banao.message', COLORS = [['#141A2C', 'Dark'], ['#2A4BA0', 'Blue'], ['#FFFFFF', 'White']] as const
const kept = () => { try { return localStorage.getItem(KEY) || FIRST } catch { return FIRST } }

export function Certificates({ of, token, all, turn, claims, hold, own, change }: { of: Klass; token: string; all: Row[]; turn: (on: boolean) => Promise<string | null>; claims: Record<string, Claim>; hold: boolean; own: boolean; change: (c: { hold?: boolean; own?: boolean; claims?: Record<string, Claim> }) => void }) {
  const [text, setText] = useState(kept), [no, setNo] = useState(''), [busy, setBusy] = useState('')
  const write = (t: string) => { setText(t); try { if (t === FIRST) localStorage.removeItem(KEY); else localStorage.setItem(KEY, t) } catch { /* only until the page closes */ } }
  const give = async (r: Row) => { setBusy(r.id); setNo(''); const a = await ask('give', { token, id: of.id, student: r.id }); setBusy(''); if (a.ok) change({ claims: { [r.id]: a.claim } }); else setNo(why(a.error)) }
  const setHold = async (v: boolean) => { change({ hold: v }); const a = await ask('hold', { token, id: of.id, hold: v }); if (!a.ok) { change({ hold: !v }); setNo(why(a.error)) } }
  const back = async (r: Row) => { setBusy(r.id); setNo(''); const a = await ask('sheet', { token, id: of.id, student: r.id, none: true }); setBusy(''); if (a.ok) change({ claims: { [r.id]: a.claim } }); else setNo(why(a.error)) }
  const setOn = async (on: boolean) => { setNo(''); const e = await turn(on); if (e) setNo(why(e)) }, done = all.filter(r => r.ticks === of.plan.ids.length)
  const workshop = of.plan.title || 'the workshop', sent = (c: Claim) => fill(text, { name: c.name, workshop, link: certLink(c.code!), date: lastDay(Date.now()) })
  const top = <><h3 id="certs-name">Certificates</h3><label class="certs-auto"><input type="checkbox" checked={!of.plan.plain} onChange={e => { e.preventDefault(); void setOn(!!of.plan.plain) }} /><span><b>This class gives certificates</b><small>{of.plan.plain ? 'Off. Students who finish see that they are done, and nothing about a certificate.' : 'Turn it off for an ordinary lesson at school.'}</small></span></label></>
  if (of.plan.plain) return <section class="certs" aria-labelledby="certs-name">{top}{no && <p class="live-no" role="alert">{no}</p>}</section>
  return <section class="certs" aria-labelledby="certs-name">{top}
    <label class="certs-auto"><input type="checkbox" checked={!hold} onChange={e => setHold(!e.currentTarget.checked)} /><span><b>Give it by itself</b><small>{hold ? 'You press a button for each student.' : 'A student who has a tick on every lesson gets the certificate at once, on their own screen.'}</small></span></label>
    {no && <p class="live-no" role="alert">{no}</p>}
    {!done.length ? <p class="certs-none">Students who finish show up here, with the email or the WhatsApp number they leave.</p>
      : <ul class="certs-list">{done.map(r => { const c = claims[r.id]; return <li key={r.id}><div><b>{c?.name ?? r.name}</b><small>{c ? [c.email, c.phone].filter(Boolean).join(' | ') || 'Left no email or number' : 'Has not opened the certificate yet'}</small></div>
        <span>{!c?.code ? <button type="button" class="btn main" disabled={busy === r.id} onClick={() => give(r)}>Give the certificate</button>
          : <>{c.email && <a class="btn" href={mailLink(c.email, `Your certificate: ${workshop}`, sent(c))}>Email</a>}{c.phone && <a class="btn" href={chatLink(c.phone, sent(c))} target="_blank" rel="noopener noreferrer">WhatsApp</a>}<Copy text={sent(c)} name={c.name} /><a class="link" href={certLink(c.code)} target="_blank" rel="noopener">See it</a></>}{c?.sheet && <button type="button" class="link" disabled={busy === r.id} onClick={() => back(r)}>Use the usual one</button>}</span></li> })}</ul>}
    <EachOwn of={of} token={token} all={all} claims={claims} hold={hold} setHold={setHold} given={(id, c) => change({ claims: { [id]: c } })} />
    <div class="certs-cols">
      <div><h4>The message</h4><p>Email and WhatsApp open with this text already written. You only press Send.</p>
        <textarea rows={8} value={text} maxLength={1500} aria-label="The message" onInput={e => write(e.currentTarget.value)} />
        <p><small>Banao fills in {'{name}'}, {'{workshop}'}, {'{link}'} and {'{date}'} for each student.</small>{text !== FIRST && <button type="button" class="link" onClick={() => write(FIRST)}>Use the first text again</button>}</p></div>
      <Design of={of} token={token} own={own} change={own => change({ own })} />
    </div>
  </section>
}
function Copy({ text, name }: { text: string; name: string }) {
  const [state, copy] = useCopy()
  return <button type="button" class="btn" aria-label={`Copy the message for ${name}`} onClick={() => copy(text)}>{state === 'yes' ? 'Copied' : state === 'failed' ? 'Could not copy' : 'Copy message'}</button>
}

/** The certificate of Banao, or the organiser's own picture with the name put in the right place */
function Design({ of, token, own, change }: { of: Klass; token: string; own: boolean; change: (own: boolean) => void }) {
  const [paper, setPaper] = useState<Paper | null>(null), [no, setNo] = useState(''), [state, setState] = useState(''), file = useRef<HTMLInputElement>(null), box = useRef<HTMLDivElement>(null), timer = useRef(0), chosen = of.plan.ids.flatMap(i => { const c = of.plan.own?.find(c => c.id === i); return c ? ownStub(c) : lessons.value.find(l => l.id === i) ?? [] })
  useEffect(() => { if (own && !paper) void ask('mypaper', { token, id: of.id }).then(r => { if (r.ok) setPaper(r.paper) }) }, [own])
  useEffect(() => () => clearTimeout(timer.current), [])
  const send = async (more: Record<string, unknown>) => { setState('Saving...'); const r = await ask('paper', { token, id: of.id, ...more }); setState(r.ok ? 'Saved' : ''); if (!r.ok) setNo(why(r.error)); return r.ok }
  const pick = async (f?: File) => {
    if (!f) return; setNo(''); setState('Reading the picture...')
    const src = await shrink(f); if (!src) { setState(''); return setNo('This file cannot be used. Choose a picture: PNG or JPG. From a PDF or a slide, save the page as a picture first.') }
    const p: Paper = { src, x: 50, y: 50, size: 6, color: '#141A2C', ...(paper && { x: paper.x, y: paper.y, size: paper.size, color: paper.color }) }, { src: _, ...place } = p
    if (await send({ src, place })) { setPaper(p); change(true) }
  }
  const move = (c: Partial<Place>) => { if (!paper) return; const p = { ...paper, ...c }; p.x = Math.max(5, Math.min(95, p.x)); p.y = Math.max(5, Math.min(95, p.y)); setPaper(p); setNo(''); clearTimeout(timer.current); const { src: _, ...place } = p; timer.current = window.setTimeout(() => send({ place }), 500) }
  const at = (e: PointerEvent) => { const r = box.current!.getBoundingClientRect(); move({ x: (e.clientX - r.left) / r.width * 100, y: (e.clientY - r.top) / r.height * 100 }) }
  const keys = (e: KeyboardEvent) => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (d && paper) { e.preventDefault(); move({ x: paper.x + d[0], y: paper.y + d[1] }) } }
  const back = async () => { clearTimeout(timer.current); if (await send({ none: true })) { setPaper(null); change(false) } }
  return <div><h4>The usual certificate</h4>
    <p>{paper ? 'Click the place where the name goes, or drag the name there.' : 'This is the certificate of Banao. You can use your own picture instead.'}</p>
    {paper ? <div ref={box} class="certs-place" tabIndex={0} role="group" aria-label="Place of the name. Move it with the arrow keys." onKeyDown={keys}
      onPointerDown={e => { if (e.button) return; e.preventDefault(); e.currentTarget.focus({ preventScroll: true }); e.currentTarget.setPointerCapture(e.pointerId); at(e) }} onPointerMove={e => { if (e.currentTarget.hasPointerCapture(e.pointerId)) at(e) }}><OwnCertificate name="Name of the student" paper={paper} /></div>
      : <div class="certs-see"><Certificate name="Name of the student" title={of.plan.title} lessons={chosen} date={today()} /></div>}
    {paper && <div class="certs-tools"><label>Size <input type="range" min={2} max={12} step={0.5} value={paper.size} onInput={e => move({ size: +e.currentTarget.value })} /></label>
      <span role="group" aria-label="Colour of the name">{COLORS.map(([c, n]) => <button type="button" key={c} class="certs-color" aria-pressed={paper.color === c} onClick={() => move({ color: c })}><i style={{ background: c }} />{n}</button>)}</span></div>}
    <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={e => { void pick(e.currentTarget.files?.[0]); e.currentTarget.value = '' }} />
    <div class="certs-do"><button type="button" class="btn" onClick={() => file.current!.click()}>{paper ? 'Choose another picture' : 'Use my own certificate'}</button>{paper && <button type="button" class="btn" onClick={back}>Use the one of Banao</button>}<span role="status">{state}</span></div>
    {no && <p class="live-no" role="alert">{no}</p>}</div>
}
