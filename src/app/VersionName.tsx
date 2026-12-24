import { useState } from 'preact/hooks'
import { version } from '../../package.json'
import Versions from './Versions'

/** The number in package.json. Two clicks, or Enter, open the list of versions. */
export function VersionName() {
  const [open, setOpen] = useState(false)
  return <><button type="button" class="version" title="Click twice to see what is new" aria-label={`Banao version ${version}: what is new`} onDblClick={() => setOpen(true)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen(true) } }}>Banao v{version}</button>{open && <Versions close={() => setOpen(false)} />}</>
}
