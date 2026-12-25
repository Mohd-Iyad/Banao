// The phone (Instruments, Phone): finds the board over Bluetooth, as the apps nRF Connect and Serial Bluetooth Terminal do on a real phone
import { useEffect, useRef, useState } from 'preact/hooks'
import { startRun } from '../app/actions'
import { onChip } from '../app/chip'
import { phone, run } from '../app/store'
import { sim } from '../sim/client'
import type { PhoneView, Service, Thing } from '../sim/phone'

/** Names from the list of the Bluetooth makers (Assigned Numbers) */
const NAMES: Record<string, string> = { '180f': 'Battery', '2a19': 'Battery level', '180a': 'About the device', '2a29': 'Maker', '2a24': 'Model', '180d': 'Heart rate', '2a37': 'Heart rate measurement', '181a': 'Environment', '2a6e': 'Temperature', '2a6f': 'Humidity', '1815': 'Automation', '2a56': 'Digital' }
const short = (uuid: string) => NAMES[uuid] ? `${NAMES[uuid]} (${uuid})` : uuid
/** Text if it looks like text, and always the bytes */
const asText = (b: number[]) => { const t = new TextDecoder().decode(Uint8Array.from(b)); return b.length && !/[\u0000-\u0009\u000b-\u001f\ufffd]/.test(t) ? t : null }
const asBytes = (b: number[]) => b.map(x => x.toString(16).toUpperCase().padStart(2, '0')).join(' ')
/** "0x01 0xFF" is two bytes, everything else is text */
export const readInput = (s: string) => /^\s*0x[\da-f]{1,2}([\s,]+0x[\da-f]{1,2})*\s*$/i.test(s) ? s.trim().split(/[\s,]+/).map(x => parseInt(x, 16)) : [...new TextEncoder().encode(s)]

function Row({ t }: { t: Thing }) {
  const [text, setText] = useState(''), words = t.value && asText(t.value), has = (c: Thing['can'][number]) => t.can.includes(c)
  return <li class="ph-thing"><code>{short(t.uuid)}</code>
    <output>{t.value ? <>{words !== null && <q>{words}</q>} <span>{asBytes(t.value) || 'empty'}</span></> : <span>{has('read') ? 'Not read yet' : has('listen') ? 'Nothing came yet' : 'Only for writing'}</span>}</output>
    <span class="ph-do">{has('read') && <button type="button" class="btn small" aria-label={`Read ${short(t.uuid)}`} onClick={() => sim.phone({ do: 'read', handle: t.handle })}>Read</button>}
      {has('listen') && <button type="button" class={`btn small${t.listening ? ' in-on' : ''}`} aria-pressed={t.listening} aria-label={`Listen to ${short(t.uuid)}`} onClick={() => sim.phone({ do: 'listen', handle: t.handle, on: !t.listening })}>{t.listening ? `Listening${t.came ? ` (${t.came})` : ''}` : 'Listen'}</button>}</span>
    {has('write') && <form onSubmit={e => { e.preventDefault(); sim.phone({ do: 'write', handle: t.handle, value: readInput(text) }) }}><input aria-label={`Write to ${short(t.uuid)}`} placeholder="on, or 0x01" value={text} spellcheck={false} maxLength={240} onInput={e => setText(e.currentTarget.value)} /><button class="btn small">Write</button></form>}
  </li>
}
const Low = ({ b }: { b: NonNullable<PhoneView['ble']> }) => <>
  <div class="in-mail-top"><p role="status">{b.link === 'on' ? <>Connected to <b>{b.name || 'a board without a name'}</b>.</> : b.link === 'joining' ? 'Connecting...' : b.seen ? <>The phone sees <b>{b.name || 'a board without a name'}</b>.</> : 'The phone does not see the board. In the code, start advertising, also after somebody has left.'}</p>
    <button type="button" class="btn small" disabled={b.link === 'off' && !b.seen} onClick={() => sim.phone({ do: b.link === 'off' ? 'join' : 'leave' })}>{b.link === 'off' ? 'Connect' : 'Disconnect'}</button></div>
  {b.why && <p class="in-warn" role="alert">{b.why}</p>}
  {b.link === 'on' && <div class="ph-list">{b.services.map((s: Service) => <section key={s.uuid}><h3>Service <code>{short(s.uuid)}</code></h3><ul>{s.things.map(t => <Row key={t.handle} t={t} />)}</ul></section>)}{!b.services.length && <p>The board offers no services.</p>}</div>}
</>
function Serial({ s }: { s: NonNullable<PhoneView['serial']> }) {
  const [text, setText] = useState(''), box = useRef<HTMLPreElement>(null)
  useEffect(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight }, [s.text])
  return <><div class="in-mail-top"><p role="status">{s.on ? <>Connected to <b>{s.name}</b>.</> : <>The phone sees <b>{s.name}</b>.</>}</p><button type="button" class="btn small" onClick={() => sim.phone({ do: s.on ? 'serial-leave' : 'serial-join' })}>{s.on ? 'Disconnect' : 'Connect'}</button></div>
    <pre ref={box} class="ph-text" tabIndex={0} aria-label="Text from the board">{s.text || (s.on ? 'Nothing came yet.' : '')}</pre>
    <form onSubmit={e => { e.preventDefault(); sim.phone({ do: 'serial-say', text: `${text}\n` }); setText('') }}><label class="wide">Text <input value={text} maxLength={200} onInput={e => setText(e.currentTarget.value)} /></label><button class="btn small" disabled={!s.on}>Send</button></form></>
}
export function Phone() {
  const { ble, serial } = phone.value ?? { ble: null, serial: null }, on = run.value === 'running'
  const why = run.value === 'compiling' ? 'Banao is building your code.' : !on ? 'Click Run. Then this phone looks for your board.' : !onChip.value ? 'Bluetooth needs the simulated ESP32. Switch it on in Extras, Build it for real.' : 'Waiting for the board to switch its Bluetooth on...'
  return <div class="in-mail">{on && ble && <Low b={ble} />}{on && serial && <Serial s={serial} />}
    {!(on && (ble || serial)) && <div class="in-mail-top"><p role="status">{why}</p>{run.value === 'stopped' && <button type="button" class="btn small" onClick={() => void startRun()}>Run the circuit</button>}</div>}</div>
}
