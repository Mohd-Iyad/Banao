import { useEffect, useState } from 'preact/hooks'
import { LinkBox } from '../share/LinkBox'
import { LONG, projectLink } from '../share/link'
import { Dialog } from './Dialog'
import { toFile } from './file'
import { readOnly, snapshot } from './store'

export default function Share({ close, save }: { close: () => void; /** Opens the Export window */ save: () => void }) {
  const [link, setLink] = useState<string | null>(null), [failed, setFailed] = useState(false)
  useEffect(() => { projectLink(readOnly.value ?? toFile(snapshot())).then(setLink, e => { console.error(e); setFailed(true) }) }, [])
  return <Dialog title="Share this project" close={close}>
    <p class="save-lead">Anyone with this link can open your circuit and its code. They get their own copy, so they cannot change yours.</p>
    {failed ? <p class="save-bad" role="alert">The link could not be made. Save the project as a file and send that instead.</p>
      : link ? <LinkBox link={link} name="Link to this project" /> : <p role="status">Making the link...</p>}
    {link && link.length > LONG && <p class="share-long"><b>This link is very long.</b> Some chat programs cut long links. A file is safer for this project.</p>}
    <p class="share-note">The project is inside the link. Nothing is uploaded. If you change something later, make a new link.</p>
    <div class="save-row"><button type="button" class="save-btn" onClick={save}>Save as a file instead</button></div>
  </Dialog>
}
