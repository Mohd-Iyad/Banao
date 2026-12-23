// The message server (MQTT): what the board sends and hears, and a place to answer it
import { useEffect, useRef, useState } from 'preact/hooks'
import { startRun } from '../app/actions'
import { run, talks } from '../app/store'
import { sim } from '../sim/client'
import { isPublic, link, SERVERS } from './publicServer'

const WHO = { you: 'You', other: 'Somebody else' }
export function Messages() {
  const [topic, setTopic] = useState<string | null>(null), [text, setText] = useState(''), [asking, setAsking] = useState(false), list = useRef<HTMLUListElement>(null)
  const all = talks.value, on = run.value === 'running', now = new Set<string>(); let joined = false
  for (const t of all) { if (t.do === 'join' || t.do === 'leave') { joined = t.do === 'join'; now.clear() } else if (t.do === 'listen') { joined = true; now.add(t.topic) } else if (t.do === 'quiet') now.delete(t.topic) }
  const said = all.filter(t => t.do === 'send'), to = topic ?? [...now].find(t => !/[+#]/.test(t)) ?? '', names = Object.keys(SERVERS)
  useEffect(() => { if (list.current) list.current.scrollTop = list.current.scrollHeight }, [said.at(-1)?.n])
  const status = run.value === 'compiling' ? 'Banao is building your code.' : !on ? 'Click Run. Then you see here what your board sends, and you can answer.' : !joined && !said.length ? 'Waiting for the board to join the message server...'
    : now.size ? <>The board listens to {[...now].map((t, i) => <>{i > 0 && ', '}<b key={t}>{t}</b></>)}.</> : 'The board does not listen to a topic yet. That needs client.subscribe in the code.'
  return <div class="in-mail">
    <div class="in-mail-top"><p role="status">{status}</p>{run.value === 'stopped' && <button type="button" class="btn small" onClick={() => void startRun()}>Run the circuit</button>}
      <div class="seg small" role="group" aria-label="Message server"><button type="button" aria-pressed={!isPublic.value} onClick={() => { setAsking(false); isPublic.value = false }}>Practice</button><button type="button" aria-pressed={isPublic.value} onClick={() => { if (!isPublic.value) setAsking(true) }}>Public</button></div></div>
    {asking && <div class="in-warn" role="alert"><p><b>Everybody in the world can read these messages, and can send their own.</b> Never send a name, an address, a phone number or a password. In the code, use topics that nobody else has, such as <b>lamp-4821/led</b>.</p>
      <button type="button" class="btn small" onClick={() => { isPublic.value = true; setAsking(false) }}>Use the public server</button> <button type="button" class="btn small" onClick={() => setAsking(false)}>Stay with practice</button></div>}
    {isPublic.value && <p class="in-warn" role="status">{link.value === 'on' ? 'You are on a public server. Everybody can read along, so never send anything private.' : link.value === 'joining' ? 'Joining the public server...' : link.value === 'unknown' ? `Banao cannot reach the server in setServer. Use one of these: ${names.join(', ')}.` : link.value === 'failed' ? 'The public server did not answer. Try another one, or click Practice.' : 'Banao joins the public server when the board does.'}</p>}
    <ul ref={list} aria-label="Messages" tabIndex={0}>{said.map(t => <li key={t.n} class={t.by ?? 'board'}><b>{t.by ? WHO[t.by] : 'Board'}</b> <span>{t.topic}</span> <q>{t.text}</q></li>)}{!said.length && on && joined && <li class="none">No messages yet.</li>}</ul>
    <form onSubmit={e => { e.preventDefault(); if (to && !/[+#]/.test(to)) sim.message(to, text) }}>
      <label>Topic <input value={to} spellcheck={false} maxLength={100} onInput={e => setTopic(e.currentTarget.value)} /></label><label class="wide">Message <input value={text} maxLength={200} onInput={e => setText(e.currentTarget.value)} /></label>
      <button class="btn small" disabled={!on || !joined || !to}>Send</button></form>
  </div>
}
