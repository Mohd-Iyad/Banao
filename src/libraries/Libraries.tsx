// Extras, Add a library: the student's own Arduino libraries, from .zip files
import { useRef, useState } from 'preact/hooks'
import { edit, project } from '../app/store'
import { Dialog } from '../save/Dialog'
import { putLibrary } from './add'
import { removeLibrary, shownOf } from './library'

export function Libraries({ close }: { close: () => void }) {
  const [told, setTold] = useState<{ ok: boolean; say: string } | null>(null), [busy, setBusy] = useState(false), pick = useRef<HTMLInputElement>(null), all = shownOf(project.value)
  const take = async (f?: File) => { if (!f) return; setBusy(true); setTold(null); const r = await putLibrary(f); setBusy(false); setTold(r); pick.current!.value = '' }
  return <Dialog title="Add a library" close={close}>
    <p class="save-lead">A library teaches the board a new part. Get it as a .zip file from its page, as you would for the Arduino IDE. On GitHub that is the button Code, then Download ZIP.</p>
    {told && <p class={told.ok ? 'save-good' : 'save-bad'} role="status">{told.say}</p>}
    <div class="save-row"><button type="button" class="save-btn main" aria-disabled={busy} onClick={() => { if (!busy) pick.current!.click() }}>{busy ? 'Reading...' : 'Choose a .zip file'}</button><input ref={pick} type="file" accept=".zip" hidden onChange={e => void take(e.currentTarget.files?.[0])} /></div>
    {all.length > 0 && <ul class="lib-list" aria-label="Libraries in this project">{all.map(l => <li key={l.name}><span><b>{l.name}</b>{l.version && ` ${l.version}`}<code>#include &lt;{l.header}&gt;</code></span>
      <button type="button" class="save-btn small" aria-label={`Take out ${l.name}`} onClick={() => { edit(p => removeLibrary(p, l.name)); setTold({ ok: true, say: `${l.name} is out of your project.` }) }}>Take out</button></li>)}</ul>}
    <p class="lib-note">The library stays in this project and in its file. Banao already has the usual ones, such as DHT, Servo and FastLED. Some libraries are made for one board only, or use parts of the chip that Banao does not have. Then Banao says so.</p>
  </Dialog>
}
