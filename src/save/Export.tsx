// Asks for the name and the kind of file before anything is saved
import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { lang, project } from '../app/store'
import { exportAs, exportName, type Kind } from './actions'
import { Dialog } from './Dialog'

const KINDS: { id: Kind; name: string; about: string }[] = [
  { id: 'banao', name: 'Banao project', about: 'Open it again in Banao' }, { id: 'pdf', name: 'PDF', about: 'To print or hand in' },
  { id: 'docx', name: 'Word', about: 'To write a report' }, { id: 'ino', name: 'Arduino code', about: 'For a real board' },
]

export default function Export({ first, from, close }: { first: Kind; from: Element; close: () => void }) {
  const [name, setName] = useState(project.value.meta.title), [kind, setKind] = useState(first), [state, setState] = useState<'ask' | 'busy' | 'failed'>('ask')
  const input = useRef<HTMLInputElement>(null), closed = useRef(false), busy = state === 'busy'
  // Before the page is drawn: until then the Close button has the focus, and a quick Enter would press it
  useLayoutEffect(() => { input.current!.focus(); input.current!.select(); return () => { closed.current = true } }, [])
  const go = async () => {
    if (busy) return
    setState('busy')
    try { await exportAs(kind, name, from, close, () => closed.current) } catch (e) { console.error(e); if (!closed.current) setState('failed') }
  }
  const change = () => { if (state === 'failed') setState('ask') }
  return (
    <Dialog title="Export project" close={close}>
      <form class="save-export" onSubmit={e => { e.preventDefault(); void go() }}>
        <label class="save-field"><b>Project name</b><input ref={input} value={name} maxLength={120} readOnly={busy} autocomplete="off" onInput={e => { setName(e.currentTarget.value); change() }} /></label>
        <fieldset disabled={busy}><legend>Kind of file</legend>
          {KINDS.map(x => x.id === 'ino' && lang.value === 'python' ? { ...x, name: 'Python code', end: 'py' } : { ...x, end: x.id }).map(k => <label key={k.id} class="save-kind"><input type="radio" name="kind" value={k.id} checked={kind === k.id} onChange={() => { setKind(k.id); change() }} /><span><b>{k.name} <i>.{k.end}</i></b><small>{k.about}</small></span></label>)}
        </fieldset>
        <p class="save-as">It will be saved as <b>{exportName(name, kind)}</b></p>
        {state === 'failed' && <p class="save-bad" role="alert"><b>The file could not be made.</b> Your work is safe. Click Try again. If that does not help, check the internet connection.</p>}
        <div class="save-go"><button class="save-btn main" aria-disabled={busy}>{state === 'failed' ? 'Try again' : 'Export'}</button><span role="status">{busy && 'Getting the file ready...'}</span></div>
      </form>
    </Dialog>
  )
}
