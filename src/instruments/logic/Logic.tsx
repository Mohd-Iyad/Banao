import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { startRun } from '../../app/actions'
import { project, run } from '../../app/store'
import { boardOf } from '../../parts/boards'
import { neat, show } from '../format'
import { typed } from '../names'
import { PointField } from '../PointField'
import { lineTip, TIPS } from '../probe'
import { DIVS } from '../scope/wave'
import { Handle, Seg, Step } from '../scope/Scope'
import '../scope/scope.css'
import { tall } from '../tabs'
import { SPEEDS, line, type Read } from './decode'
import { draw, lanes } from './draw'
import './logic.css'
import * as s from './state'

interface Got extends ReturnType<typeof s.read> { view: typeof s.view.value }
const fresh = (): Got => ({ ...s.read(), view: s.view.value })
/** While letters are read the picture changes a few times a second: slow enough to read them, and picture and letters always belong together */
function useRead(): Got {
  const [got, set] = useState<Got>(fresh), last = useRef(0), wait = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => {
    const go = () => { wait.current = undefined; last.current = performance.now(); const g = fresh(); s.seen.from = g.view.from; set(g) }, due = last.current + (s.held.peek() === null && run.peek() === 'running' && s.reader.peek().kind !== 'off' ? 400 : 0) - performance.now()
    if (due <= 0) { clearTimeout(wait.current); go() } else wait.current ??= setTimeout(go, due)
  }, [s.view.value, s.reader.value])
  useEffect(() => () => clearTimeout(wait.current), [])
  return got
}
const color = (el: Element, i: number) => { const c = TIPS[lineTip(i)].color, v = /var\((.*)\)/.exec(c); return v ? getComputedStyle(el).getPropertyValue(v[1]) : c }

function Screen({ got }: { got: Got }) {
  const canvas = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null), size = useRef({ w: 0, h: 0 }), [high, setHigh] = useState(200), [point, setPoint] = useState<{ x: number; y: number } | null>(null), grab = useRef<number | null>(null)
  const v = got.view, shown = s.there.value.flatMap((x, i) => x ? [i] : []), r = s.reader.value, boxes = r.kind === 'serial' ? r.wire : r.kind === 'i2c' ? r.data : r.kind === 'spi' ? r.spiData : -1, list = lanes(shown, boxes, high)
  const paint = () => {
    const el = canvas.current, { w, h } = size.current, ctx = el?.getContext('2d'); if (!ctx || !w) return
    const css = getComputedStyle(el!); draw(ctx, { w, h, ratio: devicePixelRatio || 1, from: v.from, to: v.to, begin: v.begin, end: v.end, lanes: lanes(shown, boxes, h), waves: v.empty ? [] : v.waves, colors: Array.from({ length: s.LINES }, (_, i) => color(el!, i)), items: got.items, style: r.style, css: n => css.getPropertyValue(n) })
  }
  const latest = useRef(paint); latest.current = paint
  useLayoutEffect(() => {
    const watch = new ResizeObserver(() => { const el = canvas.current!, w = box.current!.clientWidth, h = box.current!.clientHeight, k = devicePixelRatio || 1; size.current = { w, h }; el.width = Math.round(w * k); el.height = Math.round(h * k); setHigh(h); latest.current() })
    watch.observe(box.current!); return () => watch.disconnect()
  }, [])
  useLayoutEffect(paint)
  useEffect(() => { // not passive, so that the page does not scroll
    const el = box.current!, wheel = (e: WheelEvent) => { e.preventDefault(); const b = el.getBoundingClientRect(); if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) s.move(Math.sign(e.deltaX) * .5); else s.zoom(e.deltaY > 0 ? 1 : -1, (e.clientX - b.left) / b.width) }
    el.addEventListener('wheel', wheel, { passive: false }); return () => el.removeEventListener('wheel', wheel)
  }, [])
  const live = run.value === 'running', st = s.stopper.value, note = !shown.length ? 'Pick a point for line 1, or choose what to read' : v.empty ? live ? 'Getting ready...' : 'Run the circuit to see the lines' : st.on ? `Waiting until line ${st.line + 1} goes ${st.up ? 'up' : 'down'}` : got.busy ? null : null
  const at = point && !v.empty ? v.from + point.x * (v.to - v.from) : null, lane = point ? list.find(l => point.y >= l.top && point.y < l.top + l.h + l.band) : undefined, p = at !== null && lane ? s.pulse(lane.line, at) : null, c = s.lines.value
  return <>
    <ol class="lo-names" aria-hidden="true">{list.map(l => <li key={l.line} style={{ top: `${l.top + l.band}px`, height: `${l.h}px`, '--tag': `${Math.min(22, l.h - 2)}px` }}><i class="in-tip" style={{ background: TIPS[lineTip(l.line)].color, color: 'var(--ink)' }}>{l.line + 1}</i><span>{typed(s.points.value[l.line]!)}</span></li>)}</ol>
    <div class="sc-screen lo-screen" ref={box}
      onPointerDown={e => { if ((e.target as Element).closest('button') || e.button) return; grab.current = e.clientX; e.currentTarget.setPointerCapture(e.pointerId) }} onPointerUp={() => { grab.current = null }} onPointerCancel={() => { grab.current = null }}
      onPointerMove={e => {
        const b = box.current!.getBoundingClientRect(); if ((e.target as Element).closest('.sc-handle')) { setPoint(null); return }
        if (grab.current !== null && e.buttons & 1) { const by = (grab.current - e.clientX) / b.width * DIVS; if (Math.abs(by) > .05) { s.move(by); grab.current = e.clientX } setPoint(null) } else setPoint({ x: (e.clientX - b.left) / b.width, y: e.clientY - b.top })
      }} onPointerLeave={() => setPoint(null)}>
      <canvas ref={canvas} role="img" aria-label={`Lines of the logic analyser, ${neat(s.square.value, 's')} in each square. What was read stands below.`} />
      {list.map(l => v.loose[l.line] && !v.empty && <p key={l.line} class="lo-loose" style={{ top: `${l.top + l.band + l.h / 2}px` }}>Nothing holds this line HIGH or LOW</p>)}
      {c.on && ([0, 1] as const).map(i => <Handle key={i} cls="time" dir="x" name={`Time line ${i + 1}`} says={show(c.at[i] * s.square.value, 's')} value={c.at[i]} style={{ left: `${c.at[i] / DIVS * 100}%` }} move={x => put(i, x * DIVS)} step={n => put(i, c.at[i] + n * .05)}>{i + 1}</Handle>)}
      {at !== null && point && grab.current === null && <><i class="sc-line hair" style={{ left: `${point.x * 100}%` }} />{p && <p class={`sc-tip${point.x > .6 ? ' left' : ''}`} style={{ left: `${point.x * 100}%`, top: `${Math.max(2, Math.min(high - 30, lane!.top + lane!.band + lane!.h / 2 - 12))}px` }}>{p.high ? 'HIGH' : 'LOW'}{p.long !== null && ` for ${show(p.long, 's')}`}</p>}</>}
      {note && <p class="sc-note" role="status">{note}{st.on ? <button type="button" class="btn small" onClick={() => s.arm(false)}>Do not wait</button> : !live && shown.length > 0 && v.empty && <button type="button" class="btn small" onClick={() => void startRun()}>Run the circuit</button>}</p>}
    </div>
  </>
}
const put = (i: 0 | 1, x: number) => { const a = [...s.lines.value.at] as [number, number]; a[i] = +Math.min(DIVS, Math.max(0, x)).toFixed(2); s.lines.value = { ...s.lines.value, at: a } }

const EMPTY = { serial: 'No letters yet. Nothing was sent on this line.', i2c: 'Nothing was said on these two lines yet.', spi: 'No bytes yet. The clock has not moved.' }
function Readout({ got }: { got: Got }) {
  const r = s.reader.value, c = s.lines.value, dt = Math.abs(c.at[1] - c.at[0]) * s.square.value, x: Read = got.read
  const need = r.kind === 'serial' ? [r.wire] : r.kind === 'i2c' ? [r.data, r.clock] : r.kind === 'spi' ? [r.spiClock, r.spiData] : [], missing = need.find(i => !s.there.value[i]), text = got.items.length ? line(got.items, r.style) : ''
  return <div class="lo-read">
    {r.kind !== 'off' && (missing !== undefined ? <p>Pick a point for line {missing + 1} first.</p> : got.busy ? <p>Too much at once to read. Zoom in with <b>-</b> beside Time.</p>
      : x.is === 'bad' ? <p class="lo-bad" role="status"><b>Cannot read this.</b> {x.why}{x.speed && <button type="button" class="btn small" onClick={() => s.setReader({ speed: x.speed! })}>Use {x.speed}</button>}</p>
        : x.is === 'none' ? <p>{EMPTY[r.kind]}</p> : <p class="lo-text" title={text}><span class="sr">Read: </span>{text || 'Nothing in this part of the picture. Click Earlier or Later.'}</p>)}
    {c.on && <p>Between the lines: <b>{show(dt, 's')}</b>{dt > 0 && <> (<b>{show(1 / dt, 'Hz')}</b>)</>}</p>}
  </div>
}

function Pick({ name, tip, value, set, none }: { name: string; tip: string; value: number; set(i: number): void; none?: string }) {
  return <label class="lo-pick" data-tip={tip}><span>{name}</span><select value={value} onChange={e => set(+e.currentTarget.value)}>{none && <option value={-1}>{none}</option>}{Array.from({ length: s.LINES }, (_, i) => (s.there.value[i] || i === value) && <option key={i} value={i}>{i + 1}</option>)}</select></label>
}
const HELP = 'Point at a control to see what it does.'

export function Logic() {
  const got = useRead(), r = s.reader.value, live = run.value === 'running', held = s.held.value !== null, st = s.stopper.value, [tip, setTip] = useState(HELP), last = s.points.value.reduce((n, x, i) => x ? i + 1 : n, 0), rows = Math.min(s.LINES, Math.max(2, last + 1 + (last + 1) % 2)), used = s.there.value.some(Boolean)
  useEffect(s.startLogic, [])
  const look = (e: Event) => { const el = (e.target as Element).closest<HTMLElement>('[data-tip]'); setTip(el?.dataset.tip ?? HELP) }
  const board = !!boardOf(project.value)
  return <div class={`sc lo${tall.value.logic ? ' tall' : ''}`}>
    <div class="sc-left lo-left"><Screen got={got} /><Readout got={got} /></div>
    <div class="sc-side lo-side" onPointerOver={look} onFocusIn={look} onPointerLeave={() => setTip(HELP)}>
      <div class="sc-row">
        <button type="button" class="btn small" data-tip={held ? 'Show the lines as they are now' : 'Holds the picture still. The circuit goes on.'} aria-pressed={held} disabled={held ? !live : !used} onClick={() => held ? s.follow() : s.hold()}>{held ? 'Go on' : 'Hold still'}</button>
        <Step name="Time per square" tip="Time in one square. Less shows more detail. The mouse wheel does the same." text={neat(s.square.value, 's')} first={s.square.value <= s.TIMES[0]} last={s.square.value >= s.TIMES.at(-1)!} by={n => s.zoom(n)} />
        <button type="button" class="btn small" data-tip="Go back to the last thing that happened before this picture. You can also drag the picture." disabled={!used} onClick={() => s.jump(-1)}>Earlier</button><button type="button" class="btn small" data-tip="Go to the next thing that happens after this picture" disabled={!used} onClick={() => s.jump(1)}>Later</button>
      </div>
      <div class="lo-points">{Array.from({ length: rows }, (_, i) => <div key={i} class="sc-row" data-tip={`The point on the circuit that line ${i + 1} shows`}><PointField short want={lineTip(i)} value={s.points.value[i]} set={x => s.setPoint(i, x)} />{s.points.value[i] && <button type="button" class="btn small lo-off" aria-label={`Take line ${i + 1} away`} title={`Take line ${i + 1} away`} onClick={() => s.setPoint(i, null)}>×</button>}</div>)}</div>
      <div class="sc-row"><span class="sc-name">Read</span><Seg name="What to read" tip={`Finds the letters and numbers on the lines.${board ? ' It picks the usual pins of your board if you have not picked any.' : ''}`} value={r.kind} set={s.choose} list={[['off', 'Off'], ['serial', 'Serial'], ['i2c', 'I2C'], ['spi', 'SPI']]} />
        {r.kind !== 'off' && <Seg name="Write as" tip="A is a letter. 65 is its number. 0x41 is the same number as programmers write it (hex)." value={r.style} set={style => s.setReader({ style })} list={[['letters', 'A'], ['numbers', '65'], ['hex', '0x41']]} />}</div>
      {r.kind === 'serial' && <div class="sc-row"><Pick name="Line" tip="The line that carries the letters" value={r.wire} set={wire => s.setReader({ wire })} />
        <label class="lo-pick" data-tip="The number in Serial.begin(...). It must be the same."><span>Speed</span><select value={r.speed} onChange={e => s.setReader({ speed: +e.currentTarget.value })}>{SPEEDS.map(x => <option key={x} value={x}>{x}</option>)}</select></label></div>}
      {r.kind === 'i2c' && <div class="sc-row"><Pick name="Data (SDA)" tip="The line that carries the bits" value={r.data} set={data => s.setReader({ data })} /><Pick name="Clock (SCL)" tip="The line that says when to read a bit" value={r.clock} set={clock => s.setReader({ clock })} /></div>}
      {r.kind === 'spi' && <div class="sc-row"><Pick name="Clock" tip="The line that says when to read a bit" value={r.spiClock} set={spiClock => s.setReader({ spiClock })} /><Pick name="Data" tip="The line that carries the bits" value={r.spiData} set={spiData => s.setReader({ spiData })} /><Pick name="Select" none="none" tip="LOW while this part is being talked to. You can leave it out." value={r.select} set={select => s.setReader({ select })} />
        <Seg name="First bit" tip="Which bit comes first: the highest (MSBFIRST) or the lowest (LSBFIRST)" value={+r.top} set={x => s.setReader({ top: !!x })} list={[[1, 'High first'], [0, 'Low first']]} /></div>}
      <div class="sc-row"><span class="sc-name">Stop when</span><Pick name="line" tip="The picture stops when this line changes" value={st.line} set={x => { s.stopper.value = { ...st, line: x } }} /><Seg name="Which way" tip="Stop when the line goes up to HIGH, or down to LOW" value={+st.up} set={x => { s.stopper.value = { ...st, up: !!x } }} list={[[1, 'Up'], [0, 'Down']]} />
        <button type="button" class="btn small" data-tip="Waits for the next change and then holds the picture still" disabled={!live || !s.there.value[st.line]} aria-pressed={st.on} onClick={() => s.arm(!st.on)}>{st.on ? 'Waiting' : 'Wait for it'}</button></div>
      <div class="sc-row"><span class="sc-name">Time lines</span><Seg name="Time lines" tip="Two lines to drag. They measure the time between them." value={+s.lines.value.on} set={x => { s.lines.value = { ...s.lines.value, on: !!x } }} list={[[0, 'Off'], [1, 'On']]} /></div>
      <p class="sc-help">{tip}</p>
    </div>
  </div>
}
