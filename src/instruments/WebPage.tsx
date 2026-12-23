// The page that an ESP board serves. It runs in a closed frame that cannot reach Banao, and its clicks go to the board.
import { effect, signal } from '@preact/signals'
import { useEffect, useRef } from 'preact/hooks'
import { startRun } from '../app/actions'
import { code, run, speed } from '../app/store'
import { sim } from '../sim/client'
import type { WebReply } from '../sim/protocol'
import { live, quoted } from './live'
import { servesPages } from './tabs'

const HOST = '192.168.1.50'
/** Goes in front of the student's page: links, forms and requests ask Banao, and Banao asks the board */
const HELPER = `<script>(()=>{const wait=new Map();let n=0;const mine=u=>{const s=String(u);if(/^(https?:)?\\/\\//i.test(s)&&!s.includes('${HOST}'))return null;if(/^(#|javascript:|mailto:|tel:|data:)/i.test(s))return null;const p=s.replace(/^(https?:)?\\/\\/[^/]*/i,'');return p[0]==='/'?p:'/'+p};
const words=b=>b==null?'':b instanceof FormData?new URLSearchParams(b).toString():String(b);
const go=(path,method,body)=>parent.postMessage({go:path,method:method||'GET',body:body||''},'*');
window.bzPage={set href(u){const p=mine(u);if(p)go(p)},assign(u){this.href=u},replace(u){this.href=u},reload(){go(window.bzHere||'/')}};
HTMLFormElement.prototype.submit=function(){this.requestSubmit()};
addEventListener('click',e=>{if(e.defaultPrevented)return;const a=e.target.closest&&e.target.closest('a[href]');if(!a)return;const h=a.getAttribute('href'),p=mine(h);if(/^javascript:/i.test(h))return;e.preventDefault();if(p)go(p);else if(h[0]==='#'){const to=document.getElementById(h.slice(1));if(to)to.scrollIntoView();else if(h==='#')scrollTo(0,0)}});
addEventListener('submit',e=>{if(e.defaultPrevented)return;e.preventDefault();const f=e.target,q=new URLSearchParams(new FormData(f,e.submitter)).toString(),p=mine(f.getAttribute('action')||window.bzHere||'/');if(!p)return;const post=(f.getAttribute('method')||'').toLowerCase()==='post';go(post?p:p.split('?')[0]+(q?'?'+q:''),post?'POST':'GET',post?q:'')});
addEventListener('message',e=>{if(e.source!==parent||!e.data)return;const f=wait.get(e.data.answer);if(f){wait.delete(e.data.answer);f(e.data.reply)}});
const ask=(path,method,body)=>new Promise(r=>{wait.set(++n,r);parent.postMessage({ask:n,path,method:method||'GET',body:words(body)},'*')});
const real=window.fetch;window.fetch=(u,o={})=>{const p=mine(u.url||u);return p?ask(p,o.method,o.body).then(r=>{if(!r)throw new TypeError('No answer');return new Response([204,205,304].includes(r.code)?null:r.body,{status:r.code,headers:{'Content-Type':r.type}})}):real(u,o)};
window.XMLHttpRequest=class{readyState=0;status=0;responseText='';open(m,u){this.m=m;this.u=u;this.readyState=1}setRequestHeader(){}addEventListener(k,f){this['on'+k]=f}send(b){const p=mine(this.u);(p?ask(p,this.m,b):Promise.resolve(null)).then(r=>{this.readyState=4;this.status=r?r.code:0;this.responseText=this.response=r?r.body:'';this.onreadystatechange&&this.onreadystatechange();r?this.onload&&this.onload():this.onerror&&this.onerror()})}}})()</script>`
const text = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
const pageOf = (r: WebReply, here: string) => {
  const first = `${HELPER}<script>window.bzHere=${quoted(here)}</script>`
  return /html/.test(r.type) ? live(r.body, here).replace(/^\s*(?:<!doctype[^>]*>)?/i, d => d + first) : `${first}<pre style="font:16px monospace;white-space:pre-wrap">${text(r.body)}</pre>`
}

/** They live outside the tab, so the page is still there after a look at the meter */
const path = signal('/'), page = signal<string | null>(null), say = signal(''), shown = signal(0); let turn = 0
effect(() => { if (run.value !== 'running') { turn++; page.value = null; say.value = '' } })
const open = async (to: string, method = 'GET', body = '', hops = 0): Promise<void> => {
  const mine = ++turn; path.value = to; if (speed.value === 'line') { say.value = 'The board stands still at a line. Choose speed 1x, then click Open.'; return }
  say.value = 'Waiting for the board...'; const r = await sim.visit(method, to, body); if (mine !== turn) return
  if (r?.to && r.code >= 300 && r.code < 400 && hops < 5) { const next = r.to.replace(/^https?:\/\/[^/]*/i, ''); return open(next[0] === '/' ? next : `/${next}`, 'GET', '', hops + 1) }
  if (!r) { say.value = !(Number(speed.peek()) >= 1) ? 'The board did not answer in time. Choose speed 1x, then click Open.' : 'The board did not answer. Wait until it has joined the Wi-Fi. Then look in the code for server.begin() in setup, and server.handleClient() in loop.'; return }
  say.value = r.code >= 400 ? `The board answered with ${r.code}.` : ''; if (r.code !== 204) { page.value = pageOf(r, to); shown.value++ }
}

export function WebPage() {
  const frame = useRef<HTMLIFrameElement>(null), on = run.value === 'running'
  useEffect(() => {
    const hear = (e: MessageEvent) => {
      const w = frame.current?.contentWindow, m = e.data as { go?: unknown; ask?: unknown; path?: unknown; method?: unknown; body?: unknown }; if (!w || e.source !== w || !m || !sim) return
      const how = ['POST', 'PUT', 'DELETE'].includes(String(m.method).toUpperCase()) ? String(m.method).toUpperCase() : 'GET', body = String(m.body ?? '').slice(0, 4000)
      if (typeof m.go === 'string') void open(m.go.slice(0, 1000), how, body)
      else if (typeof m.ask === 'number') void sim.visit(how, String(m.path).slice(0, 1000), body).then(reply => w.postMessage({ answer: m.ask, reply }, '*'))
    }
    addEventListener('message', hear); return () => removeEventListener('message', hear)
  }, [])
  if (!servesPages(code.value)) return <div class="in-empty"><p>This code does not make a web page. An ESP board can: look at the example <b>Web page switch</b>.</p></div>
  return <div class="in-web">
    <form onSubmit={e => { e.preventDefault(); void open(path.value[0] === '/' ? path.value : `/${path.value}`) }}>
      <label><span class="in-host">http://{HOST}</span><input value={path.value} aria-label="Page of the board" spellcheck={false} onInput={e => { path.value = e.currentTarget.value }} /></label>
      <button class="btn small" disabled={!on}>Open</button>{run.value === 'stopped' && <button type="button" class="btn small" onClick={() => void startRun()}>Run the circuit</button>}
    </form>
    <p role="status">{run.value === 'compiling' ? 'Banao is building your code. Then you can click Open.' : !on ? 'Click Run first. When the board has joined the Wi-Fi, click Open.' : say.value || (page.value === null ? 'Wait until the board has joined the Wi-Fi. Then click Open.' : '')}</p>
    {page.value !== null && <iframe key={shown.value} ref={frame} title="The page of your board" sandbox="allow-scripts allow-forms" srcdoc={page.value} />}
  </div>
}
