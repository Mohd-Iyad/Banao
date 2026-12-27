// Which language a board is programmed in, and the change from one to the other. The ending of the file says it: main.py is Python.
import { codeOf, fileOf } from '../model/code'
import { emptyProject, type CodeFile, type Project } from '../model/types'
import { is32 } from '../compiler/boards'
import { typeOf } from '../parts/boards'

export type Lang = 'c' | 'python'
export const isPy = (f: Pick<CodeFile, 'name'> | undefined) => !!f && /\.py$/i.test(f.name)
export const langOf = (p: Project, board?: string): Lang => isPy(fileOf(p, board)) ? 'python' : 'c'
/** Is any program of this project in Python? */
export const anyPython = (p: Project) => p.code.some(isPy)
/** Boards that Python runs on here */
export const speaksPython = (type: string) => is32(type)
export const FRESH_PYTHON = 'from machine import Pin\nfrom time import sleep\n\nwhile True:\n    sleep(1)\n'

/** Changes the language of one board. The program in the other language is kept in the file, so changing back brings it back. */
export function withLang(p: Project, lang: Lang, board?: string): Project {
  if (langOf(p, board) === lang || lang === 'python' && !speaksPython(typeOf(p, board))) return p
  const old = fileOf(p, board), text = old?.other ?? (lang === 'python' ? FRESH_PYTHON : emptyProject().code[0].text), own = old?.board ?? (old ? undefined : board)
  const file: CodeFile = { name: own ? `${own}.${lang === 'python' ? 'py' : 'ino'}` : lang === 'python' ? 'main.py' : 'sketch.ino', text, ...(own && { board: own }), other: codeOf(p, board) }
  return { ...p, code: old ? p.code.map(f => f === old ? file : f) : [...p.code, file] }
}
