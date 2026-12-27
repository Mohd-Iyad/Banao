// Every board has a program of its own. The first file belongs to the first board, as it always did; the files of the others carry the id of their board.
import { isBoard } from '../parts/boards'
import { type CodeFile, type Project, emptyProject } from './types'

const FRESH = emptyProject().code[0].text
export const boardIds = (p: Project) => p.parts.filter(x => isBoard(x.type)).map(x => x.id)
const firstBoard = (p: Project) => p.parts.find(x => isBoard(x.type))?.id
/** The place of a board's file in `p.code`, or -1 */
const placeOf = (p: Project, board?: string) => { const own = p.code.findIndex(f => board !== undefined && f.board === board); return own >= 0 ? own : board === undefined || board === firstBoard(p) ? p.code.findIndex(f => !f.board) : -1 }
export const fileOf = (p: Project, board?: string): CodeFile | undefined => p.code[placeOf(p, board)]
/** The code of a board. Without an id: of the first one. */
export const codeOf = (p: Project, board?: string): string => p.code[placeOf(p, board)]?.text ?? (board === undefined || board === firstBoard(p) ? '' : FRESH)
export function withCode(p: Project, text: string, board?: string): Project {
  const at = placeOf(p, board); if (at >= 0) return p.code[at].text === text ? p : { ...p, code: p.code.map((f, i) => i === at ? { ...f, text } : f) }
  const first = board === undefined || board === firstBoard(p), file: CodeFile = first ? { name: 'sketch.ino', text } : { name: `${board}.ino`, text, board }
  return { ...p, code: first ? [file, ...p.code] : [...p.code, file] }
}
/** After boards are taken away: their code goes too, and the first board that is left has the first file. With no board left the code stays, for the next one. */
export function tidyCode(p: Project): Project {
  const ids = boardIds(p); if (!ids.length || p.code.every(f => !f.board)) return p
  const own = p.code.find(f => f.board === ids[0]), rest = p.code.filter(f => f !== own && (f.board ? ids.includes(f.board) : !own || f !== p.code.find(x => !x.board)))
  return { ...p, code: own ? [{ name: /\.py$/i.test(own.name) ? 'main.py' : 'sketch.ino', text: own.text, ...(own.other !== undefined && { other: own.other }) }, ...rest] : rest }
}
