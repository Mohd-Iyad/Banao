// Every example, given as the finished circuit, accepts itself or says why it cannot be checked. In parts, so that they run side by side.
import { expect, it } from 'vitest'
import { EXAMPLES } from '../../src/extras/examples'
import { judge, studyGoal } from '../../src/lessons/goal'
import { boardOf, boardType } from '../../src/parts/boards'
import { compile, tools } from '../extras/proof'

/** Circuits that wait for a page or typed text, have two boards, or are in Python */
const REFUSED = /one board|web page|typed text|in Python/
export const quarter = (n: number) => { for (const e of EXAMPLES.filter((_, i) => i % 4 === n)) it(e.id, async () => {
  const goal = { project: e.project }, s = await studyGoal(goal, tools); if (!s.ok) return expect(s.why).toMatch(REFUSED)
  expect(await judge(goal, s.study, e.project, boardOf(e.project) ? await compile(e.project.code[0].text, boardType(e.project)) : null, tools)).toEqual({ ok: true })
}, 60_000) }
