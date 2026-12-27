import { boardOf } from '../parts/boards'
import { REAL_SIZE } from '../compiler/real'
import { PYTHON_SIZE } from '../python/firmware'
import { chipMb } from './chip'
import { making, type Stage, WORDS } from './making'
import { compiler, project } from './store'

const STEPS: [Stage, string][] = [['check', 'Read'], ['build', 'Check and build'], ['join', 'Add libraries'], ['start', 'Start']]

/** Shows what is being done with the code after Run, over the empty Serial monitor. The words for screen readers are beside Run. */
export function MakingCard() {
  const m = making.value; if (!m) return null
  const { stage, wrong } = m, c = compiler.value, loading = stage === 'wait' && c.phase === 'loading', part = loading ? Math.min(.99, c.loaded / c.total) : 0
  const at = stage === 'made' || stage === 'chip' || stage === 'python' ? 3 : STEPS.findIndex(([s]) => s === stage), board = boardOf(project.value)
  const close = () => { making.value = null; document.querySelector<HTMLElement>('[data-guide="run"]')?.focus() }
  return <div class={`making${wrong ? ' wrong' : ''}`} role="group" aria-label="Getting the code ready">
    <p class="making-now" aria-hidden={!wrong}>{wrong?.text ?? (loading ? `Getting the compiler ready ${Math.floor(part * 100)}%` : stage === 'start' && board ? 'Starting the board' : WORDS[stage])}</p>
    {stage === 'chip' && !wrong && <p class="making-more">{chipMb.value > .05 ? `${chipMb.value.toFixed(1)} MB have arrived. ` : ''}This takes a few seconds. The first time takes longest, because about {REAL_SIZE.esp32} MB must arrive.</p>}
    {stage === 'python' && <p class="making-more">{chipMb.value > .05 ? `${chipMb.value.toFixed(1)} MB have arrived. ` : ''}The first time, about {PYTHON_SIZE} MB must arrive.</p>}
    {loading ? <div class="making-load"><div class="making-bar" role="progressbar" aria-label="Getting the compiler ready" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(part * 100)}><span style={{ width: `${part * 100}%` }} /></div><p>This is only slow the first time.</p></div>
      : <ol class="making-steps" aria-hidden="true">{STEPS.map(([s, name], i) => {
        const how = i < at ? 'done' : i > at ? '' : wrong ? 'bad' : 'now'
        return <li key={s} class={how}><span class="making-dot">{how === 'done' ? <svg viewBox="0 0 16 16"><path d="M3.5 8.5l3 3 6-7" /></svg> : how === 'bad' ? <svg viewBox="0 0 16 16"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7" /></svg> : null}</span>{name}</li>
      })}</ol>}
    {wrong && <div class="making-end"><p>The circuit has not started. Fix the red lines in the code, then click Run.</p><button type="button" class="btn small" onClick={close}>Close</button></div>}
  </div>
}
