import { useState } from 'preact/hooks'
import { Dialog } from './Dialog'
import { prepare, type Prepared, type Progress } from './offline'
import { megabytes } from './words'

export default function Prepare({ close }: { close: () => void }) {
  const [at, setAt] = useState<Progress | null>(null), [result, setResult] = useState<Prepared | null>(null), [busy, setBusy] = useState(false)
  const start = async () => {
    setBusy(true); setResult(null); setAt(null)
    try { setResult(await prepare(setAt)) } catch { setResult({ ok: false, why: 'Something went wrong while getting the files.', missing: [] }) }
    setBusy(false)
  }
  return (
    <Dialog title="Prepare for workshop" close={close}>
      <p class="save-lead">For teachers and helpers. This keeps all of Banao on this computer, so that it works in a room with slow internet or none. Do it once on each computer.</p>
      {busy && (
        <div class="save-progress">
          <p role="status">{!at ? 'Starting...' : at.doing === 'getting' ? 'Getting the files' : 'Checking what is stored'}</p>
          <progress aria-label="Progress" max={at?.total ?? 1} value={at?.done ?? 0} />
          {at && <p>{megabytes(at.done)} of {megabytes(at.total)}</p>}
        </div>
      )}
      {result?.ok && (
        <div class="save-good" role="status">
          <b>This computer is ready to work without internet</b>
          <p>{result.files} files, {megabytes(result.bytes)}, all checked.</p>
          <p>{result.kept ? 'The browser has promised to keep them.' : 'The browser may remove them if this computer runs out of room. Check again on the day.'} If this computer cleans itself when it restarts, prepare it again after that.</p>
        </div>
      )}
      {result && !result.ok && (
        <div class="save-bad" role="alert">
          <b>This computer is not ready yet</b>
          {result.why && <p>{result.why}</p>}
          {result.missing.map(m => <div><p>{m.what}: {m.files.length === 1 ? '1 file is' : `${m.files.length} files are`} missing. {m.why}</p><details><summary>Which files</summary><ul>{m.files.map(f => <li>{f}</li>)}</ul></details></div>)}
        </div>
      )}
      <div class="save-row"><button type="button" class="save-btn main" aria-disabled={busy} onClick={() => { if (!busy) void start() }}>{busy ? 'Please wait' : !result ? 'Prepare this computer' : result.ok ? 'Check again' : 'Try again'}</button></div>
    </Dialog>
  )
}
