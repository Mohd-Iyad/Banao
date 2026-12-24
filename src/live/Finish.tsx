// The student has finished every lesson: the certificate, and where to send it
import { useEffect, useRef, useState } from 'preact/hooks'
import { Spark } from '../app/Spark'
import { why } from './ask'
import { certLink } from './message'
import { claim, inClass } from './student'
import './live.css'

export function Finish({ title, plain }: { title: string; /** This class gives no certificates */ plain?: boolean }) {
  const s = inClass.value, live = !!s?.me && (!s.over || !!s.cert)
  return <section class="upnext won finish"><div><h2>{title ? `You finished ${title}` : 'You finished every lesson'}</h2>
    {plain ? <p>Every lesson has a tick. Open one again whenever you like, or try something of your own.</p> : !live ? <p>Every lesson has a tick. Show this page to your teacher to get your certificate.</p> : s!.cert ? <Ready code={s!.cert} /> : s!.asked ? <p role="status">Your teacher has your name. Your certificate shows up here as soon as it is given. Your teacher may also send it to you by email or WhatsApp.</p> : <Claim first={s!.name} />}</div>
    <Spark wire={false} /></section>
}
function Ready({ code }: { code: string }) {
  const b = useRef<HTMLAnchorElement>(null)
  return <><p role="status">Your certificate is ready. Open it, then print it or save it.</p><a class="btn main" ref={b} href={certLink(code)} target="_blank" rel="noopener">Open my certificate</a></>
}
function Claim({ first }: { first: string }) {
  const [name, setName] = useState(first), [email, setEmail] = useState(''), [phone, setPhone] = useState(''), [no, setNo] = useState(''), [busy, setBusy] = useState(false), form = useRef<HTMLFormElement>(null)
  useEffect(() => { if (no) form.current?.querySelector<HTMLElement>('[aria-invalid=true]')?.focus() }, [no])
  const go = async (e: Event) => { e.preventDefault(); if (busy) return; if (!name.trim()) return setNo('name'); setBusy(true); setNo(''); const error = await claim(name.trim(), email.trim(), phone.trim()); setBusy(false); if (error) setNo(error) }
  const field = (id: string, label: string, value: string, set: (v: string) => void, more: object) => <label><b>{label}</b><input id={`fin-${id}`} value={value} autocomplete="off" spellcheck={false} aria-invalid={no === id} aria-describedby={no ? 'fin-no' : undefined} onInput={e => { set(e.currentTarget.value); setNo('') }} {...more} /></label>
  return <form ref={form} class="claim" onSubmit={go} noValidate><p>One last thing: which name goes on your certificate?</p>
    {field('name', 'Name on the certificate', name, setName, { maxLength: 40 })}
    <p class="claim-to">Want it sent to you as well? Write your email or WhatsApp number, or a parent's. You can also leave both empty.</p>
    <div>{field('email', 'Email', email, setEmail, { type: 'email', maxLength: 100, placeholder: 'name@example.com' })}{field('phone', 'WhatsApp number', phone, setPhone, { type: 'tel', maxLength: 24, placeholder: '+91 98765 43210' })}</div>
    {no && <p id="fin-no" class="claim-no" role="alert">{why(no)}</p>}
    <button class="btn main" disabled={busy}>{busy ? 'One moment...' : 'Get my certificate'}</button>
    <p class="claim-who">Only your teacher sees the email and the number. They are deleted when the class ends.</p></form>
}
