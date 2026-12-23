// Whole sketches, from a first blink to schedulers and FreeRTOS, compiled for real and run on every board they fit.
// In the .txt files: "=== name | boards | seconds | serial=what is typed", then "> text it must print",
// "! text of the message instead of a program" or "? it must only not break Banao", then the sketch.
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import type { BoardType } from '../../src/compiler/boards'
import { emptyProject } from '../../src/model/types'
import { createWorld, HZ } from '../../src/sim/world'
import { nodeCompile } from '../../tools/precompile'

const BOARDS: Record<string, BoardType[]> = { all: ['uno', 'esp32', 'esp8266'], esp: ['esp32', 'esp8266'] }

/** Runs every `of`th sketch of a file, so that files can share the work */
export function sketches(file: string, part = 0, of = 1): void {
  const blocks = readFileSync(new URL(`${file}.txt`, import.meta.url), 'utf8').replace(/\r/g, '').split(/^=== /m).slice(1)
  blocks.filter((_, i) => i % of === part).forEach(block => {
    const [head, wanted, ...lines] = block.split('\n'), [name, boards, seconds, typed = ''] = head.split('|').map(x => x.trim())
    const kind = wanted[0], want = wanted.slice(2).replace(/\\r\\n/g, '\r\n')
    for (const board of BOARDS[boards] ?? boards.split(',') as BoardType[]) it(`${name} on ${board}`, async () => {
      const r = await nodeCompile(lines.join('\n'), board)
      if (kind === '!') { expect(r.ok ? 'it compiled' : r.problems.map(p => `${p.title} ${p.help} ${p.raw}`).join()).toContain(want); return }
      if (!r.ok) expect.fail(r.problems.map(p => `${p.title} ${p.raw}`).join('\n'))
      const world = createWorld({ ...emptyProject('stress'), parts: [{ id: 'uno', type: board, at: [0, 0] }] }, r.program, { seed: 3 })
      let said = ''
      const go = (s: number) => { for (const end = world.cycle + s * HZ; world.cycle < end && !world.stuck;) { world.run(Math.min(end, world.cycle + HZ / 30)); said += world.frame().serial } }
      if (typed) { go(0.3); world.serial(typed.replace('serial=', '').replace(/\\n/g, '\n')) }
      go(+seconds)
      expect(world.stuck).toBeFalsy()
      if (kind === '>') expect(said).toContain(want)
    }, 60_000)
  })
}
