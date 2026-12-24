// The page behind the link of a certificate. It loads nothing of the simulator, and it works on phones.
import { render } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import type { Given } from '../server/classes'
import { BackButton } from './app/BackButton'
import { Logo } from './app/Logo'
import { MadeBy } from './app/MadeBy'
import { SiteNav } from './app/SiteNav'
import { VersionName } from './app/VersionName'
import { LESSONS } from './lessons/data'
import { ask, why } from './live/ask'
import { ownStub } from './share/own'
import { Certificate, longDate, OwnCertificate, WholeCertificate } from './organise/Certificate'
import './styles/fonts.css'
import './styles/tokens.css'
import './styles/app.css'
import './styles/lessons.css'
import './organise/organise.css'
import './styles/look.css'
import './cert.css'

const home = () => location.assign('./')

function Page() {
  const [g, setG] = useState<Given | null>(null), [no, setNo] = useState(''), [n, setN] = useState(0)
  useEffect(() => { let on = true; setNo(''); void ask('show', { code: location.hash.slice(1) }).then(r => { if (!on) return; if (r.ok) { setG(r); document.title = `Certificate for ${r.name} - Banao` } else setNo(r.error) }); return () => { on = false } }, [n])
  return <div class="app">
    <header class="site"><button type="button" class="home-link" aria-label="Banao: go to the home page" title="Home page" onClick={home}><Logo /></button><h1 class="sr">Certificate</h1><SiteNav go={to => location.assign(`./#${to}`)} /></header>
    <div class="page"><div class="page-in"><main class="org">
      <div class="toprow"><BackButton to="Home page" go={home} /></div>
      {g ? <>
        <div class="org-head"><div><h2>Well done, {g.name}!</h2><p>You finished {g.title || 'all the lessons'}. This certificate is yours to keep.</p></div></div>
        <div class="org-cols"><div class="cert-paper">{g.sheet ? <WholeCertificate name={g.name} src={g.sheet} /> : g.paper ? <OwnCertificate name={g.name} paper={g.paper} /> : <Certificate name={g.name} title={g.title} lessons={g.ids.flatMap(i => { const c = g.own?.find(c => c.id === i); return c ? ownStub(c) : LESSONS.find(l => l.id === i) ?? [] })} date={longDate(new Date(g.date))} />}</div>
          <aside class="org-plan cert-keep"><h3>Keep your certificate</h3><button type="button" class="btn main" onClick={() => print()}>Print or save as PDF</button><p>To save it, choose <b>Save as PDF</b> in the window that opens.</p>
            <h3>Nothing happens?</h3><p>Open this page in Chrome or Safari. Some chat apps cannot print.</p></aside></div>
      </> : <div class="org-head"><div role={no ? 'alert' : 'status'}><h2>{no ? 'No certificate here' : 'Opening your certificate...'}</h2>{no && <p>{why(no)}</p>}{no && no !== 'nocert' && <button type="button" class="btn main cert-again" onClick={() => setN(n + 1)}>Try again</button>}</div></div>}
    </main></div>
    <footer class="fine"><span>Banao is independent and not endorsed by Arduino. <a class="link" href="./#credits">Credits and licences</a></span><VersionName /><MadeBy /></footer></div></div>
}
render(<Page />, document.getElementById('root')!)
addEventListener('hashchange', () => location.reload())
