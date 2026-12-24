// The page behind the link of a certificate. It loads nothing of the simulator, and it works on phones.
import { render } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import type { Given } from '../server/classes'
import { Logo } from './app/Logo'
import { LESSONS } from './lessons/data'
import { ask, why } from './live/ask'
import { Certificate, longDate, OwnCertificate } from './organise/Certificate'
import './styles/fonts.css'
import './styles/tokens.css'
import './styles/app.css'
import './organise/organise.css'
import './cert.css'

/** The way on, so that the page is not a dead end */
const More = () => <p class="cert-more cert-tip"><b>What will you build next?</b><a href="./">Open Banao</a></p>

function Page() {
  const [g, setG] = useState<Given | null>(null), [no, setNo] = useState(''), [n, setN] = useState(0)
  useEffect(() => { let on = true; setNo(''); void ask('show', { code: location.hash.slice(1) }).then(r => { if (!on) return; if (r.ok) { setG(r); document.title = `Certificate for ${r.name} - Banao` } else setNo(r.error) }); return () => { on = false } }, [n])
  if (!g) return <main class="page"><header class="cert-hero sheet-bar"><Logo /><div role={no ? 'alert' : 'status'}><h1>{no ? why(no) : 'Opening your certificate...'}</h1></div>
    {no && no !== 'nocert' && <button type="button" class="cert-go" onClick={() => setN(n + 1)}>Try again</button>}</header>{no && <More />}</main>
  return <main class="page"><header class="cert-hero sheet-bar"><Logo /><div><h1>Well done, {g.name}!</h1><p>Keep it: press the button and choose <b>Save as PDF</b>.</p></div>
    <button type="button" class="cert-go" onClick={() => print()}>Print or save as PDF</button></header>
    <div class="sheet certpage"><div class="cert-frame">{g.paper ? <OwnCertificate name={g.name} paper={g.paper} /> : <Certificate name={g.name} title={g.title} lessons={g.ids.flatMap(i => LESSONS.find(l => l.id === i) ?? [])} date={longDate(new Date(g.date))} />}</div>
      <p class="cert-tip">Nothing happens? Open this page in Chrome or Safari. Some chat apps cannot print.</p></div><More /></main>
}
render(<Page />, document.getElementById('root')!)
addEventListener('hashchange', () => location.reload())
