import { startRun } from '../app/actions'
import { project, run, selected, view } from '../app/store'
import { controlValue, setControl } from '../editor/state'
import { partName } from '../editor/words'
import { boardOf } from '../parts/boards'
import { SPECS } from '../sim/board/specs'
import { PARTS } from '../parts'
import { picture, SHAPES, SIGGEN } from '../parts/siggen'
import { neat } from './format'
import { Number_, type Slider } from './Supply'

const of = (id: string) => PARTS.siggen.controls.find(c => c.id === id)!
const [SHAPE, HZ, HEIGHT, MIDDLE] = ['shape', 'hz', 'height', 'middle'].map(of) as Slider[], ON = of('on')
const say = (v: number) => `${+v.toFixed(2)} V`

function One({ id }: { id: string }) {
  const p = project.value, on = !!controlValue(id, ON), [shape, hz, height, middle] = [SHAPE, HZ, HEIGHT, MIDDLE].map(c => controlValue(id, c) as number)
  const high = middle + height / 2, low = middle - height / 2, top = Math.min(SIGGEN.top, high), bottom = Math.max(-SIGGEN.top, low), cut = top < high || bottom > low, board = boardOf(p), most = board && (SPECS as Record<string, { volts: number }>)[board.type]?.volts
  const [light, says] = !on ? ['Output is off', 'Nothing comes out until you switch it on.'] : cut ? ['Too high', `It cannot go past ${SIGGEN.top} V, so the tops are cut off flat. Make the height smaller.`]
    : most && (top > most + .05 || bottom < -.05) ? ['Too much for a board pin', `A pin of your board can only take 0 to ${most} V.`] : run.value === 'stopped' ? ['Ready', 'Click Run to start the circuit.'] : ['Working', `One wave takes ${neat(1 / hz, 's')}. Look at it with the Oscilloscope.`]
  return <section class="in-supply in-gen" aria-label={partName(p, PARTS, id)}>
    <div class="in-side"><h3><button type="button" class="link" title="Show this part on the circuit" onClick={() => { view.value = '2d'; selected.value = [id] }}>{partName(p, PARTS, id)}</button></h3>
      <div class="in-switch"><button type="button" role="switch" aria-checked={on} aria-label="Output" onClick={() => setControl(id, ON, !on)}><em /></button><span>Output: <b>{on ? 'On' : 'Off'}</b></span></div>
      {on && run.value === 'stopped' && <button type="button" class="btn small" onClick={() => void startRun()}>Run the circuit</button>}</div>
    <div class="in-shapes" role="radiogroup" aria-label="Shape">{SHAPES.map((name, i) => <label key={name} class={shape === i ? 'on' : ''}><input type="radio" class="sr" name={`gen-${id}`} checked={shape === i} onChange={() => setControl(id, SHAPE, i)} />
      <svg viewBox="0 0 52 24" width="52" height="24" aria-hidden="true"><path d={picture(i, false, 3, 12, 46, 9)} fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" /></svg>{name}</label>)}</div>
    <Number_ id={id} c={HZ} name="Frequency" tip="Waves in one second" /><Number_ id={id} c={HEIGHT} name="Height" tip="Lowest to highest point" /><Number_ id={id} c={MIDDLE} name="Middle" tip="The voltage halfway up" />
    <div class="in-live"><p>From <b>{say(bottom)}</b> to <b>{say(top)}</b></p><p class={`in-light${on ? cut || light.startsWith('Too') ? ' limit' : ' fine' : ''}`}><i aria-hidden="true" /><b>{light}</b></p><p>{says}</p></div>
  </section>
}
export function Generator() {
  const all = project.value.parts.filter(p => p.type === 'siggen')
  return all.length ? <div class="in-supplies">{all.map(p => <One key={p.id} id={p.id} />)}</div> : <div class="in-empty"><p>There is no signal generator in this circuit. Find <b>Signal generator</b> in the parts list and put it on the table.</p></div>
}
