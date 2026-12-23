// Some sites do not let other pages read them. Then a person can open the page, copy its text and paste it here for the sketch.
import { useState } from 'preact/hooks'
import { shutPages } from '../app/store'
import { sim } from '../sim/client'

export function ShutPage() {
  const all = Object.entries(shutPages.value), [url, had] = all.findLast(([, t]) => t === null) ?? all.at(-1) ?? ['', null], [text, setText] = useState<Record<string, string>>({})
  if (!url) return <div class="in-empty"><p>Every page opened well.</p></div>
  const now = text[url] ?? had ?? ''
  return <div class="in-shut">
    <p><b>{had === null ? 'This page did not open for your code.' : 'Your code now reads the text you pasted.'}</b> {had === null ? 'The site may not let Banao read it, or there is no internet. You can bring the text yourself:' : 'It does not change by itself. Paste again for something newer.'}</p>
    <ol><li><a href={url} target="_blank" rel="noopener noreferrer">Open the page<span class="sr"> in a new tab</span></a> <small>{url}</small></li><li>Copy all of its text: Ctrl+A, then Ctrl+C.</li>
      <li><label for="in-shut-text">Paste it here: Ctrl+V.</label><textarea id="in-shut-text" spellcheck={false} value={now} onInput={e => setText({ ...text, [url]: e.currentTarget.value })} /></li></ol>
    <button type="button" class="btn small" disabled={!now || now === had} onClick={() => sim.paste(url, now)}>Give it to my code</button>
  </div>
}
