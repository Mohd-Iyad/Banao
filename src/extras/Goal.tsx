// The written goal of an exercise: a teacher writes it, it travels in the file, and it stands above the circuit
import { createPortal } from 'preact/compat'
import { useState } from 'preact/hooks'
import { edit, project, readOnly } from '../app/store'
import { Dialog } from '../save/Dialog'
import { panel } from './panel'
import { useTopHost } from './topHost'

export const LONGEST = 300
export function setGoal(text: string) {
  const goal = text.replace(/\s+/g, ' ').trim().slice(0, LONGEST)
  edit(p => { if ((p.meta.goal ?? '') === goal) return p; const { goal: _, ...meta } = p.meta; return { ...p, meta: goal ? { ...meta, goal } : meta } })
}

export function GoalDialog({ close }: { close: () => void }) {
  const was = project.peek().meta.goal ?? '', [text, setText] = useState(was)
  return <Dialog title="Write a goal" close={close}>
    <form onSubmit={e => { e.preventDefault(); setGoal(text); close() }}>
      <p class="save-lead">Say what others should do with this circuit. It shows above the circuit, and it goes into the file when you click Export.</p>
      <label class="ex-goal-box">Goal<textarea rows={3} maxLength={LONGEST} value={text} placeholder="Make the LED blink faster when you turn the knob" onInput={e => setText(e.currentTarget.value)} /></label>
      <div class="ex-goal-acts"><button class="btn main" disabled={!text.trim() && !was}>{text.trim() || !was ? 'Show this goal' : 'Remove the goal'}</button><button type="button" class="btn" onClick={close}>Cancel</button></div>
    </form>
  </Dialog>
}

export function GoalBar() {
  const goal = project.value.meta.goal, host = useTopHost(!!goal); if (!goal || !host) return null
  return createPortal(<section class="ex-hunt" aria-label="Goal"><div class="ex-hunt-row"><p class="ex-hunt-say"><span><b>Goal:</b> {goal}</span></p>
    {readOnly.value === null && <span class="ex-hunt-acts"><button type="button" class="btn small" onClick={() => { panel.value = 'goal' }}>Change</button></span>}</div></section>, host)
}
