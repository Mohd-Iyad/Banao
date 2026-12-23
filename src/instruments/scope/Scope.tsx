import { useComputed } from '@preact/signals'
import type { ComponentChildren } from 'preact'
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { startRun } from '../../app/actions'
import { frame, run, scope } from '../../app/store'
import { neat, percent, show, trust } from '../format'
import { PointField } from '../PointField'
import { EVERY } from '../steady'
import { tall } from '../tabs'
import { draw } from './draw'
import './scope.css'
import * as s from './state'
import { crosses, DIVS, measure, ROWS, stepOf, TIMES, TRIGGER_AT, type Wave, VOLTS } from './wave'

/** Something on the screen that can be dragged, or moved with the arrow keys */
export function Handle({ cls, name, says, value, dir, move, step, style, children }: { cls: string; name: string; says: string; value: number; dir: 'x' | 'y'; /** 0 to 1 across or down the screen */ move(to: number): void; step(by: number): void; style: Record<string, string>; children?: ComponentChildren }) {
  const drag = (e: PointerEvent) => { if (!(e.buttons & 1)) return; const b = (e.currentTarget as Element).closest('.sc-screen')!.getBoundingClientRect(); move(Math.min(1, Math.max(0, dir === 'x' ? (e.clientX - b.left) / b.width : (e.clientY - b.top) / b.height))) }
  return <button type="button" role="slider" class={`sc-handle ${cls}`} aria-label={name} aria-valuenow={value} aria-valuetext={says} aria-orientation={dir === 'x' ? 'horizontal' : 'vertical'} title={`${name}: ${says}. Drag, or use the arrow keys`} style={style}
    onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); e.currentTarget.focus(); e.preventDefault() }} onPointerMove={drag}
    onKeyDown={e => { const by = e.key === 'ArrowUp' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowDown' || e.key === 'ArrowLeft' ? -1 : 0; if (by) { e.preventDefault(); step(by * (e.shiftKey ? 5 : 1)) } }}>{children}</button>
}
const at = (y: number) => `clamp(10px, ${(y * 100).toFixed(2)}%, calc(100% - 10px))`

function Screen() {
  const canvas = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null), size = useRef({ w: 0, h: 0 }), [point, setPoint] = useState<number | null>(null)
  const set = scope.value, v = s.view.value, t = s.trace.value, tr = set.trigger, c = s.cursors.value, shown = s.points.value.map((r, i) => !!r && !s.silent.value[i]) as [boolean, boolean]
  const paint = () => {
    const el = canvas.current, { w, h } = size.current, ctx = el?.getContext('2d'); if (!ctx || !w) return
    const css = getComputedStyle(el!); draw(ctx, s.trace.peek(), { w, h, ratio: devicePixelRatio || 1, show: shown, y: (x, ch) => s.toY(x, ch), css: n => css.getPropertyValue(n) })
  }
  useLayoutEffect(() => {
    const watch = new ResizeObserver(() => { const el = canvas.current!, w = box.current!.clientWidth, h = box.current!.clientHeight, k = devicePixelRatio || 1; size.current = { w, h }; el.width = Math.round(w * k); el.height = Math.round(h * k); paint() })
    watch.observe(box.current!); return () => watch.disconnect()
  }, [])
  useLayoutEffect(paint)
  const live = run.value === 'running', any = shown.some(Boolean), waiting = live && any && !s.still.value && tr.mode !== 'auto' && (!t || !t.triggered), note = s.auto.value ?? (!s.points.value.some(Boolean) ? 'Pick a point for channel A' : s.silent.value.find((w, i) => w && s.points.value[i]) ?? (!live && !t ? 'Run the circuit to see the wave' : waiting ? 'Waiting for the trigger' : null))
  const vDiv = v.volts[tr.channel], level = (x: number) => s.setTrigger({ level: +(Math.round(x / vDiv * 20) / 20 * vDiv).toFixed(4) })
  const under = point === null || !t ? null : Math.min(t.n - 1, Math.floor(point * t.n))
  return <div class="sc-screen" ref={box} onPointerMove={e => { if (!(e.target as Element).closest('.sc-handle')) { const b = box.current!.getBoundingClientRect(); setPoint((e.clientX - b.left) / b.width) } else setPoint(null) }} onPointerLeave={() => setPoint(null)}>
    <canvas ref={canvas} role="img" aria-label={`Screen of the oscilloscope, ${neat(set.secPerDiv, 's')} in each square. The readings are in the table beside it.`} />
    {([0, 1] as const).map(ch => shown[ch] && <Handle key={ch} cls={`pos ${'ab'[ch]}`} dir="y" name={`Position of channel ${'AB'[ch]}`} says={`0 V is ${v.pos[ch]} squares from the middle`} value={v.pos[ch]} style={{ top: at(s.toY(0, ch)) }}
      move={y => s.setView(ch, { pos: Math.round((0.5 - y) * ROWS * 10) / 10 })} step={n => s.setView(ch, { pos: Math.max(-4, Math.min(4, +(v.pos[ch] + n * 0.2).toFixed(1))) })}>{'AB'[ch]}</Handle>)}
    {any && <><i class="sc-line level" style={{ top: `${s.toY(tr.level, tr.channel) * 100}%` }} />
      <Handle cls="level" dir="y" name="Trigger level" says={show(tr.level, 'V')} value={tr.level} style={{ top: at(s.toY(tr.level, tr.channel)) }} move={y => level(s.toVolts(y, tr.channel))} step={n => level(tr.level + n * vDiv / 10)}>T</Handle></>}
    {t && any && crosses(t, tr) && <i class="sc-mark" title="The trigger happened here" style={{ left: `${TRIGGER_AT * 100}%` }} />}
    {c.kind === 'time' && ([0, 1] as const).map(i => <Handle key={`t${i}`} cls="time" dir="x" name={`Time line ${i + 1}`} says={show(c.time[i] * set.secPerDiv, 's')} value={c.time[i]} style={{ left: `${c.time[i] / DIVS * 100}%` }} move={x => put('time', i, x * DIVS)} step={n => put('time', i, c.time[i] + n * 0.05)}>{i + 1}</Handle>)}
    {c.kind === 'volts' && ([0, 1] as const).map(i => <Handle key={`v${i}`} cls="volts" dir="y" name={`Volt line ${i + 1}`} says={`${c.level[i]} squares`} value={c.level[i]} style={{ top: at(0.5 - c.level[i] / ROWS) }} move={y => put('level', i, (0.5 - y) * ROWS)} step={n => put('level', i, c.level[i] + n * 0.05)}>{i + 1}</Handle>)}
    {under !== null && any && Number.isFinite(t!.lo[0][under]) && <><i class="sc-line hair" style={{ left: `${point! * 100}%` }} /><p class={`sc-tip${point! > 0.6 ? ' left' : ''}`} style={{ left: `${point! * 100}%` }}>{show(point! * DIVS * set.secPerDiv, 's')}{([0, 1] as const).map(ch => shown[ch] && <span key={ch}><i class={'ab'[ch]} />{show((t!.lo[ch][under] + t!.hi[ch][under]) / 2, 'V')}</span>)}</p></>}
    {note && <p class="sc-note" role="status">{note}{!live && s.points.value.some(Boolean) && !s.auto.value && <button type="button" class="btn small" onClick={() => void startRun()}>Run the circuit</button>}</p>}
  </div>
}
function put(what: 'time' | 'level', i: 0 | 1, x: number) { const c = s.cursors.value, a = [...c[what]] as [number, number]; a[i] = +Math.min(what === 'time' ? DIVS : 4, Math.max(what === 'time' ? 0 : -4, x)).toFixed(2); s.cursors.value = { ...c, [what]: a } }

/** Text that changes at most 5 times a second */
function useReadings(): (Wave | null)[] {
  const make = () => ([0, 1] as const).map(ch => { const t = s.trace.peek(); return t && s.points.peek()[ch] && !s.silent.peek()[ch] ? measure(t, ch, scope.peek().secPerDiv) : null }), [w, setW] = useState(make)
  useEffect(() => { const t = setInterval(() => setW(make()), EVERY); return () => clearInterval(t) }, [])
  return w
}
const WHY = { flat: 'steady', slow: 'less than one wave', fast: 'too close together' }
function Readings() {
  const w = useReadings(), c = s.cursors.value, sec = scope.value.secPerDiv, dt = Math.abs(c.time[1] - c.time[0]) * sec, on = ([0, 1] as const).filter(ch => s.points.value[ch])
  return <div class="sc-read">
    <table><thead><tr><th><span class="sr">Channel</span></th><th title="The top of the wave">Highest</th><th title="The bottom of the wave">Lowest</th><th title="What a slow meter would show">Average</th><th title="How many waves there are in one second">Waves a second</th><th title="Share of each wave that is high, also called duty">Time on</th></tr></thead>
      <tbody>{(on.length ? on : [0 as const]).map(ch => { const x = w[ch], n = x && trust(x.rough); return <tr key={ch}><th><i class={`sc-key ${'ab'[ch]}`} />{'AB'[ch]}</th><td>{x ? show(x.high, 'V') : '-'}</td><td>{x ? show(x.low, 'V') : '-'}</td><td>{x ? show(x.mean, 'V') : '-'}</td>
        <td class={x && !x.hz ? 'words' : ''}>{!x ? '-' : x.hz ? show(x.hz, 'Hz', n!) : WHY[x.why ?? 'flat']}</td><td>{x?.duty != null ? percent(x.duty) : '-'}</td></tr> })}</tbody></table>
    {c.kind === 'time' && <p>Between the lines: <b>{show(dt, 's')}</b>{dt > 0 && <>, as long as one wave of <b>{show(1 / dt, 'Hz')}</b></>}</p>}
    {c.kind === 'volts' && <p>Between the lines: {on.map(ch => <b key={ch}><i class={`sc-key ${'ab'[ch]}`} />{show(Math.abs(c.level[1] - c.level[0]) * s.view.value.volts[ch], 'V')} </b>)}</p>}
  </div>
}

export function Seg<T extends string | number>({ name, tip, value, set, list }: { name: string; tip: string; value: T; set(v: T): void; list: [T, string][] }) {
  return <div class="seg small" role="group" aria-label={name} data-tip={tip}>{list.map(([v, label]) => <button type="button" key={v} aria-pressed={v === value} onClick={() => set(v)}>{label}</button>)}</div>
}
export function Step({ name, tip, text, by, first, last }: { name: string; tip: string; text: string; by(n: 1 | -1): void; first: boolean; last: boolean }) {
  return <div class="sc-step" role="group" aria-label={name} data-tip={tip}><button type="button" class="btn small" aria-label={`Less: ${name}`} disabled={first} onClick={() => by(-1)}>-</button><output>{text}</output><button type="button" class="btn small" aria-label={`More: ${name}`} disabled={last} onClick={() => by(1)}>+</button></div>
}
const HELP = 'Point at a control to see what it does.'

export function Scope() {
  const set = scope.value, tr = set.trigger, v = s.view.value, held = !!s.still.value, single = useComputed(() => scope.value.trigger.mode === 'single' && !!frame.value?.scope?.held && !s.still.value), [tip, setTip] = useState(HELP), side = useRef<HTMLDivElement>(null)
  useEffect(s.startScope, [])
  const look = (e: Event) => { const el = (e.target as Element).closest<HTMLElement>('[data-tip]'); setTip(el?.dataset.tip ?? HELP) }
  const channel = (ch: 0 | 1) => { const k = ch ? 'b' : 'a'; return <div class="sc-row">
    <div data-tip={`The point on the circuit that line ${'AB'[ch]} shows`}><PointField short want={k} value={set[k]} set={r => s.change({ [k]: r })} /></div>
    <Step name={`Volts per square, channel ${'AB'[ch]}`} tip="Volts in one square. Less makes the wave taller." text={neat(v.volts[ch], 'V')} first={v.volts[ch] <= VOLTS[0]} last={v.volts[ch] >= VOLTS.at(-1)!} by={n => s.setView(ch, { volts: stepOf(VOLTS, v.volts[ch], n) })} />
    <Seg name={`What channel ${'AB'[ch]} shows`} tip="All: the real volts (DC). Changes: only the wobble (AC)." value={set.coupling[ch]} set={x => s.change({ coupling: ch ? [set.coupling[0], x] : [x, set.coupling[1]] })} list={[['dc', 'All'], ['ac', 'Changes']]} /></div> }
  return <div class={`sc${tall.value.scope ? ' tall' : ''}`}>
    <div class="sc-left"><Screen /><Readings /></div>
    <div class="sc-side" ref={side} onPointerOver={look} onFocusIn={look} onPointerLeave={() => setTip(HELP)}>
      <div class="sc-row">
        <button type="button" class="btn small main" data-tip="Finds good settings for the wave by itself" onClick={() => void s.autoSet()}>Auto set</button>
        {single.value ? <button type="button" class="btn small" data-tip="Waits for the trigger once more" onClick={s.again}>Take another</button>
          : <button type="button" class="btn small" data-tip={held ? 'Show the wave as it is now' : 'Holds the picture still. The circuit goes on.'} aria-pressed={held} onClick={() => { s.still.value = held ? null : frame.value?.scope ?? null }}>{held ? 'Go on' : 'Hold still'}</button>}
        <span class="sc-name">Time</span><Step name="Time per square" tip="Time in one square. Less spreads the wave out." text={neat(set.secPerDiv, 's')} first={set.secPerDiv <= TIMES[0]} last={set.secPerDiv >= TIMES.at(-1)!} by={n => s.change({ secPerDiv: stepOf(TIMES, set.secPerDiv, n) })} />
      </div>
      {channel(0)}{channel(1)}
      <div class="sc-row"><div data-tip="Where 0 V is measured from, usually GND"><PointField short want="ground" value={s.ground.value} set={r => s.change({ ground: r })} /></div>
        <span class="sc-name">Lines</span><Seg name="Measuring lines" tip="Two lines to drag. They measure the time or volts between them." value={s.cursors.value.kind} set={kind => { s.cursors.value = { ...s.cursors.value, kind } }} list={[['off', 'Off'], ['time', 'Time'], ['volts', 'Volts']]} /></div>
      <div class="sc-row"><span class="sc-name">Trigger</span><Seg name="Trigger channel" tip="This wave keeps the picture steady. Drag T to set its level." value={tr.channel} set={channel => s.setTrigger({ channel })} list={[[0, 'A'], [1, 'B']]} />
        <Seg name="Trigger direction" tip="Start when the wave goes up, or down, through the T line" value={tr.edge} set={edge => s.setTrigger({ edge })} list={[['rise', 'Up'], ['fall', 'Down']]} />
        <Seg name="Trigger mode" tip="Auto: always draws. Normal: waits for T. Single: one picture." value={tr.mode} set={mode => s.setTrigger({ mode })} list={[['auto', 'Auto'], ['normal', 'Normal'], ['single', 'Single']]} /></div>
      <p class="sc-help">{tip}</p>
    </div>
  </div>
}
