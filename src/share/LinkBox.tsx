import { useRef } from 'preact/hooks'
import { useCopy } from './copy'

/** A link and the button that copies it */
export function LinkBox({ link, label = 'Copy the link', name = 'Link' }: { link: string; label?: string; name?: string }) {
  const [copied, copy] = useCopy(), field = useRef<HTMLInputElement>(null)
  return <div class="linkbox">
    <div><input ref={field} readOnly value={link} aria-label={name} onFocus={e => e.currentTarget.select()} />
      <button type="button" class="btn main" onClick={() => { field.current!.select(); copy(link) }}>{copied === 'yes' ? 'Copied' : label}</button></div>
    <p role="status">{copied === 'yes' ? 'Now paste it into a chat or a mail: press Ctrl and V together.' : copied === 'failed' ? 'The browser did not let Banao copy. The link is selected: press Ctrl and C together.' : ''}</p>
  </div>
}
