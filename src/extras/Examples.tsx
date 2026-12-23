import { tell } from '../save/actions'
import { Dialog } from '../save/Dialog'
import { saveNow } from '../save/store'
import { goBench } from '../app/place'
import { instrumentsOpen, scope } from '../app/store'
import { pointed } from '../lessons/state'
import { tab } from '../instruments/tabs'
import { Drawing } from './Drawing'
import { type Example, EXAMPLES } from './examples'

async function open(e: Example, close: () => void, at: Element | null) {
  const kept = await saveNow(); close()
  if (!kept) return tell('Your work could not be saved, so the example was not opened. Click Export first.', at ?? document.body)
  goBench(structuredClone(e.project))
  if (e.scope) { const { a, b, secPerDiv } = e.scope; scope.value = { ...scope.value, a, b, ground: null, secPerDiv, trigger: { ...scope.value.trigger, channel: 0, level: 2.5, mode: 'auto' } }; tab.value = 'scope'; instrumentsOpen.value = true }
  pointed.value = { at: { el: 'run' }, say: `Click Run. ${e.tryThis}` }
}

/** Finished projects to open on the workbench. What was there goes to My projects. */
export function Examples({ close, from }: { close: () => void; from: Element | null }) {
  return <Dialog title="Examples" wide close={close}>
    <p class="save-lead">Finished circuits that work. Open one, run it, then change it. Your own work stays in My projects.</p>
    <ul class="ex-gallery">{EXAMPLES.map(e => <li key={e.id}><button type="button" data-example={e.id} onClick={() => void open(e, close, from)}><span class="ex-pic"><Drawing project={e.project} /></span><b>{e.project.meta.title}</b><span>{e.about}</span></button></li>)}</ul>
  </Dialog>
}
