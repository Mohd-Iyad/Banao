// Build it for real: one page with everything needed at a real table, made for paper too
import { boardIds } from '../model/code'
import { Back } from '../app/Back'
import { useMemo, useState } from 'preact/hooks'
import { goBench } from '../app/place'
import { project } from '../app/store'
import { exportSketch } from '../save/actions'
import type { WireColor } from '../model/types'
import { Drawing } from './Drawing'
import { isEsp } from '../compiler/boards'
import { boardType } from '../parts/boards'
import { RealCheck } from './RealCheck'
import { realBuild } from './realBuild'
import './extras.css'
import './print.css'

export function RealBuild() {
  const p = project.value, first = boardIds(p)[0], b = useMemo(() => realBuild(p), [p]), numbers = useMemo(() => new Map(b.joints.flatMap(g => g.list).map(j => [j.id, j.n])), [b])
  const [done, setDone] = useState<Record<string, boolean>>({}), tick = (id: string) => ({ checked: !!done[id], onChange: () => setDone(d => ({ ...d, [id]: !d[id] })) }), color = (id: string) => p.wires.find(w => w.id === id)!.color as WireColor
  if (!p.parts.length) return <div class="rb-none"><p>Build a circuit first. Then this page tells you how to make it on a real table.</p><button type="button" class="btn main" onClick={() => goBench()}>Back to the workbench</button></div>
  const off = b.warnings[0], board = boardType(p)
  return <article class="rb">
    <div class="rb-bar"><Back to="Back to the workbench" go={() => goBench()} /><span /><button type="button" class="btn main" onClick={() => print()}>Print this page</button></div>
    <header class="rb-head"><h2>{b.title}</h2><p>Build it for real, step by step. Tick each box when it is done.</p></header>

    <section class="rb-draw"><Drawing project={p} numbers={numbers} label={`Drawing of ${b.title}`} /><p class="rb-note">The number on each wire is its number in the list below.</p></section>

    <section><h3>You need</h3><ul class="rb-needs">{b.needs.map(n => <li key={n.name + n.detail}><label><input type="checkbox" {...tick(`n ${n.name} ${n.detail}`)} /><span><b>{n.count} x {n.name}</b>{n.detail && <small>{n.detail}</small>}{n.rare && <em>Not in most starter kits</em>}</span></label></li>)}</ul></section>

    <section class="rb-care"><h3>Take care</h3><ul>{b.warnings.map(w => <li key={w}>{w}</li>)}</ul></section>

    <section><h3>1. Put the parts in</h3><ul class="rb-list"><li class="rb-first"><label><input type="checkbox" {...tick('off')} /><span><b>Power off.</b> {off.replace(/ before.*/, '')} first.</span></label></li>
      {b.places.map(x => <li key={x.id}><label><input type="checkbox" {...tick(`p ${x.id}`)} /><span><b>{x.name}</b>{x.legs.length > 0 && <>: {x.legs.map(([leg, at], i) => <span key={leg}>{i > 0 && ', '}{leg} in <b>{at}</b></span>)}</>}. <span class="rb-how">{x.how}</span></span></label></li>)}</ul></section>

    {b.joints.length > 0 && <section><h3>2. Connect the wires</h3>{b.joints.map(g => <div key={g.title} class="rb-group"><h4>{g.title}</h4><p class="rb-note">{g.note}</p><ul class="rb-list wires">{g.list.map(j => <li key={j.id}><label><input type="checkbox" {...tick(`w ${j.id}`)} /><i class="rb-num">{j.n}</i><i class="rb-color" style={{ background: `var(--w-${color(j.id)})` }} /><span>{j.text}</span></label></li>)}</ul></div>)}</section>}

    {b.code !== null && <section><h3>3. Put the code on the board</h3><ol class="rb-steps">{b.upload.map((s, i) => <li key={s}>{s}{i === 0 && <button type="button" class="btn small rb-save" onClick={e => exportSketch(e.currentTarget, undefined, first)}>Save as .{b.python ? 'py' : 'ino'}</button>}</li>)}</ol>
      {board && isEsp(board) && !b.python && <RealCheck code={b.code} board={board} />}
      <pre class="rb-code"><code>{b.code}</code></pre>
      {b.more.map(m => <div key={m.id}><h4>The code for the {m.name}</h4><p class="rb-note">Unplug the first board and connect this one. Then do the same steps with this code.</p><ol class="rb-steps">{m.upload.map((s, i) => <li key={s}>{s}{i === 0 && <button type="button" class="btn small rb-save" onClick={e => exportSketch(e.currentTarget, `${m.id}.${m.python ? 'py' : 'ino'}`, m.id)}>Save as .{m.python ? 'py' : 'ino'}</button>}</li>)}</ol>
        <pre class="rb-code"><code>{m.code}</code></pre></div>)}</section>}

    <section class="rb-help"><h3>If it does not work</h3><dl>{b.trouble.map(([see, check]) => <div key={see}><dt>{see}</dt><dd>{check}</dd></div>)}</dl></section>
  </article>
}
