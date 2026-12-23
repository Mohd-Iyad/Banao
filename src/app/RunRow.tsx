import { useEffect, useState } from 'preact/hooks'
import type { Speed } from '../sim/protocol'
import { sim } from '../sim/client'
import { checking } from '../lessons/state'
import { restart, runNote, setSpeed, started, toggleRun } from './actions'
import { statusOf } from './status'
import { compiler, frame, run, speed } from './store'

const SPEEDS: [Speed, string, string][] = [[1, '1x', 'Real speed'], [0.1, '1/10', '10 times slower'], [0.01, '1/100', '100 times slower'], ['line', 'Line by line', 'Stop after every code line']]

/** Slower than asked for, for more than a second */
function useSlow() {
  const [slow, setSlow] = useState(false), f = frame.value, asked = speed.value === 'line' ? 0 : speed.value, behind = run.value === 'running' && !!f && f.t > 0.5 * asked && f.speed < asked * 0.85
  useEffect(() => { const t = setTimeout(() => setSlow(behind), behind ? 1200 : 600); return () => clearTimeout(t) }, [behind])
  return slow && run.value === 'running'
}

export function RunRow() {
  const on = run.value !== 'stopped', testing = on && checking.value, now = statusOf(run.value, compiler.value, frame.value, speed.value, useSlow(), !!started.value, runNote.value), s = testing ? { tone: 'live', text: 'Testing your circuit...' } : now
  return <div class="runbar" role="group" aria-label="Run the circuit">
    <button type="button" class={`btn run ${on ? 'stop' : 'main'}`} data-guide="run" title={`${on ? 'Stop' : 'Run'} (Ctrl+Enter)`} onClick={toggleRun}>{on ? 'Stop' : 'Run'}</button>
    <button type="button" class="btn" title="Start the board from the beginning" disabled={testing} onClick={restart}>Restart</button>
    <div class={`status ${s.tone}`}><span class="dot" /><span>{s.text}</span></div>
    <span class="sr" role="status">{s.text.replace(/\d+:\d+|\d+%/, '')}</span>
    <div class="speed"><span id="speed-name">Speed</span>
      <div class="seg small" role="group" aria-labelledby="speed-name" data-guide="speed">{SPEEDS.map(([v, name, about]) => <button type="button" key={name} title={about} aria-pressed={speed.value === v} onClick={() => setSpeed(v)}>{name}</button>)}</div>
      {speed.value === 'line' && <button type="button" class="btn small" disabled={run.value !== 'running'} onClick={() => sim.nextLine()}>Next line</button>}</div>
  </div>
}
