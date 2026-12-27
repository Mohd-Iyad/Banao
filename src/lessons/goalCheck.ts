// The page's side of a checked task: compiles the finished circuit once, and tries circuits out in a worker
import { compile } from '../compiler/client'
import type { Program } from '../compiler/types'
import type { Tools } from '../extras/hideFault'
import { recorder } from '../extras/recorder'
import { librariesOf, usedBy } from '../libraries/library'
import { boardOf } from '../parts/boards'
import type { Project } from '../model/types'
import { anyPython } from '../python/files'
import type { Judged } from './engine'
import { judge, readyToCheck, type Studied, studyGoal } from './goal'
import type { Goal } from './types'

const { record, stop } = recorder(), studies = new WeakMap<Project, Studied>()
export const stopGoal = stop
const toolsFor = (p: Project): Tools => ({ record, compile: async (text, board) => { const c = await compile(text, board, undefined, usedBy(text, await librariesOf(p))); if (!c.ok && c.problems.some(x => x.ours)) throw new Error('No compiler'); return c.ok ? c.program : null } })
const PYTHON = 'Banao can only check programs in C++, and yours is in Python. Ask your teacher to have a look.'
const UNSURE = 'Banao could not check this circuit. Ask your teacher to have a look.'

export async function checkGoal(goal: Goal, mine: Project, program: Program | null): Promise<Judged> {
  const no: Judged = { ok: false, unsure: true, message: UNSURE }; stop()
  if (anyPython(mine)) return { ...no, message: PYTHON }
  // A program that only the compiler of the real board could build does not run on the stand-in chip
  if (boardOf(mine) && !program?.bytes.length) return no
  try {
    const s = studies.get(goal.project) ?? await studyGoal(goal, toolsFor(goal.project)); studies.set(goal.project, s)
    return s.ok ? await judge(goal, s.study, mine, boardOf(mine) ? { ...program!, app: undefined } : null, { record }) : no
  } catch { return no }
}
export async function tryGoal(goal: Goal, start: Project): Promise<Studied> {
  try { return await readyToCheck(goal, start, toolsFor(goal.project)) } catch { return { ok: false, why: 'Banao could not try the finished circuit out. Check the internet, then choose it again.' } }
}
