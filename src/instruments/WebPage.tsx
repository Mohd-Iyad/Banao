// The page that an ESP board serves. It runs in a closed frame that cannot reach Banao, and its clicks go to the board.
import { effect, signal, untracked } from '@preact/signals'
import { useEffect, useRef } from 'preact/hooks'
import { startRun } from '../app/actions'
import { board, code, project, run, speed } from '../app/store'
import { sim } from '../sim/client'
import type { WebReply } from '../sim/protocol'
import { homeOf, OWN_HOME } from '../sim/board/peers'
import { live, quoted, withFiles } from './live'
import { ownWifi, servesPages } from './tabs'
import { isEsp } from '../compiler/boards'

/** WebSocket and EventSource, for the student's page. A line to another computer is a real one. */
const LINES = `const where=u=>{const m=/^(?:(?:wss?|https?):)?\\/\\/([^/:?#]*)(?::(\\d*))?(.*)$/i.exec(u);if(!m)return[mine(u),80];return m[1]&&![window.bzHost,'${OWN_HOME}','undefined','localhost'].includes(m[1])&&!/\\.local$/.test(m[1])?null:[m[3][0]==='/'?m[3]:'/'+m[3],+m[2]||80]};
const base=class extends EventTarget{fire(k,e){this.dispatchEvent(e);const f=this['on'+k];if(typeof f==='function')f.call(this,e)}start(p,stream){this.readyState=0;const id=this.id=++n;lines.set(id,s=>{if(this.id!==id)return;if(s.is==='open'){this.readyState=1;this.fire('open',new Event('open'))}else if(s.is==='close'){lines.delete(id);this.gone()}else this.got(s)});parent.postMessage({line:id,open:p[0],port:p[1],stream},'*')}tell(m){parent.postMessage({line:this.id,...m},'*')}};
const RealSocket=window.WebSocket,states=(c,o)=>{for(const x of[c,c.prototype])for(const k in o)Object.defineProperty(x,k,{value:o[k]})};
const Socket=class extends base{constructor(u){super();const p=where(String(u));this.url=String(u);this.protocol=this.extensions='';this.binaryType='blob';this.bufferedAmount=0;this.start(p,false)}
gone(){const was=this.readyState;this.readyState=3;if(!was)this.fire('error',new Event('error'));this.fire('close',new CloseEvent('close',{code:was?1000:1006,wasClean:!!was}))}
got(s){const d=s.data;this.fire('message',new MessageEvent('message',{data:typeof d==='string'?d:this.binaryType==='blob'?new Blob([d]):d.slice().buffer}))}
send(d){if(this.readyState===0)throw new DOMException('Still in CONNECTING state','InvalidStateError');if(this.readyState!==1)return;if(d instanceof Blob)d.arrayBuffer().then(b=>this.tell({say:new Uint8Array(b)}));else this.tell({say:d instanceof ArrayBuffer?new Uint8Array(d):ArrayBuffer.isView(d)?new Uint8Array(d.buffer,d.byteOffset,d.byteLength).slice():String(d)})}
close(){if(this.readyState>1)return;this.readyState=2;this.tell({shut:true});const id=this.id;setTimeout(()=>{if(lines.delete(id)){this.readyState=3;this.fire('close',new CloseEvent('close',{code:1000,wasClean:true}))}})}};
states(Socket,{CONNECTING:0,OPEN:1,CLOSING:2,CLOSED:3});
window.WebSocket=new Proxy(Socket,{construct:(c,a)=>where(String(a[0]))?new c(...a):new RealSocket(...a)});
const RealEvents=window.EventSource,Events=class extends base{constructor(u){super();this.url=String(u);this.start(this.to=where(this.url),true)}
gone(){if(this.readyState===2)return;this.readyState=0;this.fire('error',new Event('error'));setTimeout(()=>{if(this.readyState===0)this.start(this.to,true)},3000)}
got(s){this.fire(s.name,new MessageEvent(s.name,{data:s.data}))}
close(){this.readyState=2;lines.delete(this.id);this.tell({shut:true})}};
states(Events,{CONNECTING:0,OPEN:1,CLOSED:2});
window.EventSource=new Proxy(Events,{construct:(c,a)=>where(String(a[0]))?new c(...a):new RealEvents(...a)});`
/** Goes in front of the student's page: links, forms and requests ask Banao, and Banao asks the board */
const HELPER = `<script>(()=>{const wait=new Map(),lines=new Map();let n=0;const mine=u=>{const s=String(u);if(/^(https?:)?\\/\\//i.test(s)&&!s.includes(window.bzHost)&&!s.includes('${OWN_HOME}'))return null;if(/^(#|javascript:|mailto:|tel:|data:)/i.test(s))return null;const p=s.replace(/^(https?:)?\\/\\/[^/]*/i,'');return p[0]==='/'?p:'/'+p};
const words=b=>b==null?'':b instanceof FormData?new URLSearchParams(b).toString():b instanceof ArrayBuffer||ArrayBuffer.isView(b)?new TextDecoder().decode(b):String(b);
const kind=(b,h)=>{const own=h&&new Headers(h).get('Content-Type');return b instanceof FormData||b instanceof URLSearchParams?'':own||(b==null?'':'text/plain;charset=UTF-8')};
const go=(path,method,body)=>parent.postMessage({go:path,method:method||'GET',body:body||''},'*');
window.bzPage={protocol:'http:',port:'',hash:'',get host(){return window.bzHost},get hostname(){return window.bzHost},get origin(){return'http://'+window.bzHost},get pathname(){return(window.bzHere||'/').split('?')[0]},get search(){const q=(window.bzHere||'').split('?')[1];return q?'?'+q:''},get href(){return this.origin+(window.bzHere||'/')},set href(u){const p=mine(u);if(p)go(p)},assign(u){this.href=u},replace(u){this.href=u},reload(){go(window.bzHere||'/')}};
HTMLFormElement.prototype.submit=function(){this.requestSubmit()};
addEventListener('click',e=>{if(e.defaultPrevented)return;const a=e.target.closest&&e.target.closest('a[href]');if(!a)return;const h=a.getAttribute('href'),p=mine(h);if(/^javascript:/i.test(h))return;e.preventDefault();if(p)go(p);else if(h[0]==='#'){const to=document.getElementById(h.slice(1));if(to)to.scrollIntoView();else if(h==='#')scrollTo(0,0)}});
addEventListener('submit',e=>{if(e.defaultPrevented)return;e.preventDefault();const f=e.target,q=new URLSearchParams(new FormData(f,e.submitter)).toString(),p=mine(f.getAttribute('action')||window.bzHere||'/');if(!p)return;const post=(f.getAttribute('method')||'').toLowerCase()==='post';go(post?p:p.split('?')[0]+(q?'?'+q:''),post?'POST':'GET',post?q:'')});
addEventListener('message',e=>{if(e.source!==parent||!e.data)return;const l=lines.get(e.data.line);if(l)return l(e.data.says);const f=wait.get(e.data.answer);if(f){wait.delete(e.data.answer);f(e.data.reply)}});
const ask=async(path,method,body,headers)=>{const type=kind(body,headers);if(body instanceof Blob)body=await body.text();return new Promise(r=>{wait.set(++n,r);parent.postMessage({ask:n,path,method:method||'GET',body:words(body),type},'*')})};
const real=window.fetch;window.fetch=(u,o={})=>{const p=mine(u.url||u);return p?ask(p,o.method,o.body,o.headers).then(r=>{if(!r)throw new TypeError('No answer');return new Response([204,205,304].includes(r.code)?null:r.body,{status:r.code,headers:{'Content-Type':r.type}})}):real(u,o)};
window.XMLHttpRequest=class extends EventTarget{readyState=0;status=0;statusText='';responseText='';responseType='';response='';responseURL='';timeout=0;withCredentials=false;upload=new EventTarget();
fire(k){const e=new ProgressEvent(k);this.dispatchEvent(e);const f=this['on'+k];if(typeof f==='function')f.call(this,e)}
open(m,u){this.m=String(m).toUpperCase();this.u=String(u);this.h={};this.back={};this.gone=false;this.readyState=1;this.fire('readystatechange')}setRequestHeader(k,v){this.h[k]=v}overrideMimeType(){}
getAllResponseHeaders(){return Object.entries(this.back).map(([k,v])=>k+': '+v+'\\r\\n').join('')}getResponseHeader(k){return this.back[String(k).toLowerCase()]??null}
abort(){if(this.readyState===1&&!this.gone){this.gone=true;this.status=0;this.fire('abort');this.fire('loadend')}}
send(b){window.fetch(this.u,{method:this.m,headers:this.h,body:this.m==='GET'||this.m==='HEAD'||b==null?undefined:b}).then(async r=>({r,t:this.responseType==='arraybuffer'?await r.arrayBuffer():this.responseType==='blob'?await r.blob():await r.text()}),()=>null).then(x=>{if(this.gone)return;this.readyState=4;if(x){this.status=x.r.status;this.statusText=x.r.statusText;this.responseURL=x.r.url||this.u;this.back=Object.fromEntries(x.r.headers);if(typeof x.t==='string')this.responseText=x.t;this.response=x.t;if(this.responseType==='json')try{this.response=JSON.parse(x.t)}catch{this.response=null}}this.fire('readystatechange');this.fire(x?'load':'error');this.fire('loadend')})}};
for(const[k,v]of Object.entries({UNSENT:0,OPENED:1,HEADERS_RECEIVED:2,LOADING:3,DONE:4}))window.XMLHttpRequest[k]=window.XMLHttpRequest.prototype[k]=v;
${LINES}})()</script>`
const text = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
const pageOf = (r: WebReply, here: string, host: string) => {
  const first = `${HELPER}<script>window.bzHere=${quoted(here)};window.bzHost='${host}'</script>`
  return /html/.test(r.type) ? live(r.body, here).replace(/^\s*(?:<!doctype[^>]*>)?/i, d => d + first) : `${first}<pre style="font:16px monospace;white-space:pre-wrap">${text(r.body)}</pre>`
}

/** The address of the board whose code is on the screen */
const hostOf = () => ownWifi(code.value) ? OWN_HOME : homeOf(Math.max(0, project.value.parts.filter(x => isEsp(x.type)).findIndex(x => x.id === board.value)))
/** Most lines that a page keeps open */
const MOST_LINES = 8

/** They live outside the tab, so the page is still there after a look at the meter */
const path = signal('/'), page = signal<string | null>(null), say = signal(''), shown = signal(0); let turn = 0
effect(() => { if (run.value !== 'running') { turn++; page.value = null; say.value = '' } })
effect(() => { void board.value; turn++; page.value = null; say.value = '' })
const open = async (to: string, method = 'GET', body = '', hops = 0): Promise<void> => {
  const mine = ++turn; path.value = to; if (speed.value === 'line') { say.value = 'The board stands still at a line. Choose speed 1x, then click Open.'; return }
  say.value = 'Waiting for the board...'; const r = await sim.visit(method, to, body); if (mine !== turn) return
  if (r?.to && r.code >= 300 && r.code < 400 && hops < 5) { const next = r.to.replace(/^https?:\/\/[^/]*/i, ''); return open(next[0] === '/' ? next : `/${next}`, 'GET', '', hops + 1) }
  if (!r) { say.value = !(Number(speed.peek()) >= 1) ? 'The board did not answer in time. Choose speed 1x, then click Open.' : 'The board did not answer. Wait until it has joined the Wi-Fi. Then look in the code for server.begin() in setup, and server.handleClient() in loop.'; return }
  if (/html/.test(r.type)) { r.body = await withFiles(r.body, to, async at => { const f = await sim.visit('GET', at); return f && f.code < 300 && mine === turn ? f.body : null }); if (mine !== turn) return }
  say.value = r.code >= 400 ? `The board answered with ${r.code}.` : ''; if (r.code !== 204) { page.value = pageOf(r, to, untracked(hostOf)); shown.value++ }
}

export function WebPage() {
  const frame = useRef<HTMLIFrameElement>(null), on = run.value === 'running'
  useEffect(() => {
    const lines = new Map<number, ReturnType<typeof sim.line>>()
    const hear = (e: MessageEvent) => {
      const w = frame.current?.contentWindow, m = e.data as { go?: unknown; ask?: unknown; path?: unknown; method?: unknown; body?: unknown; type?: unknown; line?: unknown; open?: unknown; port?: unknown; stream?: unknown; say?: unknown; shut?: unknown }; if (!w || e.source !== w || !m || !sim) return
      if (typeof m.line === 'number') {
        const id = m.line, tell = (says: unknown) => w.postMessage({ line: id, says }, '*')
        if (typeof m.open === 'string') { if (lines.size >= MOST_LINES) tell({ is: 'close' }); else lines.set(id, sim.line(m.open.slice(0, 1000), Number(m.port) || 80, !!m.stream, says => { if (says.is === 'close') lines.delete(id); tell(says) })) }
        else if (m.shut) { lines.get(id)?.close(); lines.delete(id) }
        else if (typeof m.say === 'string') lines.get(id)?.say(m.say.slice(0, 16_000)); else if (m.say instanceof Uint8Array) lines.get(id)?.say(m.say.slice(0, 16_000))
        return
      }
      const how = ['POST', 'PUT', 'DELETE'].includes(String(m.method).toUpperCase()) ? String(m.method).toUpperCase() : 'GET', body = String(m.body ?? '').slice(0, 4000)
      if (typeof m.go === 'string') void open(m.go.slice(0, 1000), how, body)
      else if (typeof m.ask === 'number') void sim.visit(how, String(m.path).slice(0, 1000), body, String(m.type ?? '').replace(/[^\w/+.;= -]/g, '').slice(0, 100)).then(reply => w.postMessage({ answer: m.ask, reply }, '*'))
    }
    addEventListener('message', hear); return () => { removeEventListener('message', hear); for (const l of lines.values()) l.close() }
  }, [shown.value])
  if (!servesPages(code.value)) return <div class="in-empty"><p>This code does not make a web page. An ESP board can: look at the example <b>Web page switch</b>.</p></div>
  return <div class="in-web">
    <form onSubmit={e => { e.preventDefault(); void open(path.value[0] === '/' ? path.value : `/${path.value}`) }}>
      <label><span class="in-host">http://{hostOf()}</span><input value={path.value} aria-label="Page of the board" spellcheck={false} onInput={e => { path.value = e.currentTarget.value }} /></label>
      <button class="btn small" disabled={!on}>Open</button>{run.value === 'stopped' && <button type="button" class="btn small" onClick={() => void startRun()}>Run the circuit</button>}
    </form>
    <p role="status">{run.value === 'compiling' ? 'Banao is building your code. Then you can click Open.' : !on ? 'Click Run first. When the board has joined the Wi-Fi, click Open.' : say.value || (page.value === null ? 'Wait until the board has joined the Wi-Fi. Then click Open.' : '')}</p>
    {page.value !== null && <iframe key={shown.value} ref={frame} title="The page of your board" sandbox="allow-scripts allow-forms" srcdoc={page.value} />}
  </div>
}
