// What stands between the blocks and the code of a project. Small, because the code box needs it before Blockly is ever loaded.
import { programKey } from '../compiler/key'
import type { Project } from '../model/types'

/** `blocks` is Blockly's own saved workspace, with one more field: the mark of the code that was made from it */
export const mark = (code: string) => programKey(code)
const markIn = (blocks: string): unknown => { try { return (JSON.parse(blocks) as { made?: unknown } | null)?.made } catch { return undefined } }

const plain = (code: string) => code.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, '')
export const isEmptySketch = (code: string) => ['', 'voidsetup(){}voidloop(){}', 'voidsetup(){}', 'voidloop(){}'].includes(plain(code))

/** `ready`: the blocks can open. `typed`: somebody typed in the code that the blocks made. `other`: there is code, and there were never any blocks. */
export type Standing = 'ready' | 'typed' | 'other'
export function standing(p: Pick<Project, 'code' | 'blocks'>): Standing {
  const code = p.code[0]?.text ?? ''
  if (p.blocks) return markIn(p.blocks) === mark(code) ? 'ready' : 'typed'
  return isEmptySketch(code) ? 'ready' : 'other'
}
