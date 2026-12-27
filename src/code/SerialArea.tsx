import { useComputed, useSignal } from '@preact/signals'
import { code, lang, run, serialText } from '../app/store'
import { sim } from '../sim/client'
import { SerialGraph } from './Graph'
import { lastReadings, type Reading } from './serial'
import { blank } from './text'
import { SerialText } from './SerialText'
import { useSerial } from './useSerial'

export interface Volts { label: string; value: number | null }

function LastNumber() {
  const n = useSignal<Reading[]>([])
  useSerial(text => { n.value = lastReadings(text) }, 100)
  if (n.value.length < 2) return <div>Number the code prints<b>{n.value[0]?.value ?? '--'}</b></div>
  return <>{n.value.slice(0, 3).map((r, i) => <div key={i} title={r.name}><span class="serial-name">{r.name}</span><b>{r.value}</b></div>)}</>
}

function Send() {
  const text = useSignal(''), sent = useSignal('')
  if (run.value !== 'running') return <p class="serial-send">To send text to your code, click Run first.</p>
  const go = (e: Event) => { e.preventDefault(); if (!text.value) return; sim.serial(text.value + '\n'); sent.value = text.value; text.value = '' }
  return <form class="serial-send" onSubmit={go}>
    <input value={text.value} onInput={e => { text.value = e.currentTarget.value }} aria-label="Text to send to your code" placeholder={sent.value ? `Sent: ${sent.value}` : 'Type text for your code'} autocomplete="off" spellcheck={false} maxLength={200} />
    <button class="code-btn">Send</button>
    <span class="code-sr" role="status">{sent.value && `Sent: ${sent.value}`}</span>
  </form>
}

export function SerialArea({ volts }: { volts?: Volts }) {
  const graph = useSignal(false), empty = useComputed(() => !serialText.value), silent = useComputed(() => { const c = run.value === 'running' && lang.value === 'c' ? blank(code.value) : ''; return /\bSerial\s*\.\s*(print|write)/.test(c) && !/\bSerial\s*\.\s*begin\b/.test(c) }), v = volts?.value
  return <section class="serial" data-guide="serial" aria-labelledby="serial-name">
    <div class="code-bar"><h2 id="serial-name">Serial monitor</h2>
      <div class="code-seg" role="group" aria-label="Show as"><button type="button" aria-pressed={!graph.value} onClick={() => { graph.value = false }}>Text</button><button type="button" aria-pressed={graph.value} onClick={() => { graph.value = true }}>Graph</button></div>
      <button type="button" class="code-btn" disabled={empty.value} onClick={() => { serialText.value = '' }}>Clear</button>
    </div>
    {(run.value !== 'stopped' || !empty.value || v != null) && <div class="serial-reads">
      {volts && <div data-guide="volts">{volts.label}<b>{v == null ? '--' : `${(Math.abs(v) < 0.005 ? 0 : v).toFixed(2)} V`}</b></div>}
      <LastNumber />
    </div>}
    <div class="serial-body">
      {graph.value ? <SerialGraph /> : empty.value ? <p class="serial-empty">{silent.value ? <>Your code prints with Serial, but setup() has no <code>Serial.begin(9600);</code> So nothing can show up here.</> : <>{run.value === 'running' ? 'Nothing printed yet. ' : ''}Text shows up here when your code runs a line with <code>{lang.value === 'python' ? 'print' : 'Serial.println'}</code></>}</p> : <SerialText />}
    </div>
    <Send />
  </section>
}
