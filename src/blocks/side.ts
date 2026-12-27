// Code or blocks: which of the two the code panel shows. Loaded with the code box, so nothing of Blockly may come in here.
import { computed, effect, signal, untracked } from '@preact/signals'
import { project, table } from '../app/store'
import { codeOf } from '../model/code'
import { type Standing, standing } from './standing'

export const side = signal<'code' | 'blocks'>('code')
/** The question that stands over the code, after a click on Blocks */
export const asking = signal<Exclude<Standing, 'ready'> | null>(null)
/** What the blocks do when they open: `restore` writes the old blocks over the typed code, `fresh` starts with none */
export const entering = signal<'restore' | 'fresh' | null>(null)

const blocks = computed(() => project.value.blocks)
const now = computed(() => { const p = { code: [{ name: '', text: codeOf(project.value) }], blocks: blocks.value }; return standing(p) })

export const showCode = () => { asking.value = null; entering.value = null; side.value = 'code' }
export function showBlocks() {
  if (side.value === 'blocks') return
  if (now.value === 'ready') side.value = 'blocks'; else asking.value = now.value
}
export function answer(how: 'restore' | 'fresh') { asking.value = null; entering.value = how; side.value = 'blocks' }

let seen = -1
/** Runs while the workbench shows its code panel. Another project opens the way it was made; an undo that brings back typed code shows the code. */
export const watchSide = () => effect(() => {
  const t = table.value, how = now.value
  untracked(() => {
    if (t !== seen) { seen = t; asking.value = null; entering.value = null; side.value = how === 'ready' && (blocks.value || side.value === 'blocks') ? 'blocks' : 'code' }
    else if (how === 'ready') asking.value = null
    else if (side.value === 'blocks' && !entering.value) side.value = 'code'
  })
})
