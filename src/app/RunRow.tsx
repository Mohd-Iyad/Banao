import { useEffect, useState } from 'preact/hooks'
import type { Speed } from '../sim/protocol'
import { sim } from '../sim/client'
import { checking } from '../lessons/state'
import { chipNote } from './chip'
import { restart, runNote, setSpeed, started, toggleRun } from './actions'
import { making } from './making'
import { hasBuzzer, setSound, soundOn } from './sound'
import { statusOf } from './status'
import { compiler, frame, project, run, speed } from './store'
import { anyPython } from '../python/files'

const SPEEDS: [Speed, string, string][] = [[2, '2x', '2 times faster'], [1.5, '1.5x', '1.5 times faster'], [1, '1x', 'Real speed'], [0.1, '1/10', '10 times slower'], [0.01, '1/100', '100 times slower'], ['line', 'Line by line', 'Stop after every code line']]

/** Slower than asked for, for more than a second */
function useSlow() {
  const [slow, setSlow] = useState(false), f = frame.value, asked = speed.value === 'line' ? 0 : speed.value, behind = run.value === 'running' && !!f && f.t > 0.5 * asked && f.speed < asked * 0.85
  useEffect(() => { const t = setTimeout(() => setSlow(behind), behind ? 1200 : 600); return () => clearTimeout(t) }, [behind])
  return slow && run.value === 'running'
}

function SoundButton() {
  const on = soundOn.value
  return <button type="button" class="btn small icon sound" aria-pressed={on} aria-label="Sound" title={on ? 'Sound is on' : 'Sound is off'} onClick={() => setSound(!on)}>
    <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8v4h3l4 3.5v-11L6 8z" fill="currentColor" />{on ? <path d="M13 7.5a3.5 3.5 0 0 1 0 5M15.3 5a7 7 0 0 1 0 10" /> : <path d="M13.5 8l4 4M17.5 8l-4 4" />}</svg>
  </button>
}

export function RunRow() {
  const on = run.value !== 'stopped', testing = on && checking.value, now = statusOf(run.value, compiler.value, frame.value, speed.value, useSlow(), !!started.value, runNote.value, making.value), s = testing ? { tone: 'live', text: 'Testing your circuit...' } : now
  return <div class="runbar" role="group" aria-label="Run the circuit">
    <button type="button" class={`btn run ${on ? 'stop' : 'main'}`} data-guide="run" title={`${on ? 'Stop' : 'Run'} (Ctrl+Enter)`} onClick={e => { if (e.detail < 2) toggleRun() }}>{on ? 'Stop' : 'Run'}</button>
    <button type="button" class="btn" data-guide="restart" title="Start the board from the beginning" disabled={testing || !on} onClick={restart}>Restart</button>
    <div class={`status ${s.tone}`}><span class="dot" /><span>{s.text}</span></div>
    <span class="sr" role="status">{run.value === 'compiling' && compiler.value.phase !== 'loading' ? 'Checking and building your code' : s.text.replace(/\d+:\d+|\d+%/, '')}</span>
    <div class="speed"><span id="speed-name">Speed</span>
      <div class="seg small" role="group" aria-labelledby="speed-name" data-guide="speed">{SPEEDS.filter(([v]) => v !== 'line' || !anyPython(project.value)).map(([v, name, about]) => <button type="button" key={name} title={about} aria-pressed={speed.value === v} onClick={() => setSpeed(v)}>{name}</button>)}</div>
      {speed.value === 'line' && <button type="button" class="btn small" disabled={run.value !== 'running'} onClick={() => sim.nextLine()}>Next line</button>}
      {hasBuzzer.value && speed.value !== 'line' && <SoundButton />}</div>
    {on && chipNote.value && <p class="chip-note" role="status">{chipNote.value}</p>}
  </div>
}
