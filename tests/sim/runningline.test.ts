import { expect, it } from 'vitest'
import { EXAMPLES } from '../../src/extras/examples'
import { createWorld, HZ } from '../../src/sim/world'
import { nodeCompile } from '../../tools/precompile'

// A delay at the end of loop() is not called but jumped to, so the chip keeps no trace of it
it('shows the line of a delay, also when it is the last one of loop()', async () => {
  const { project } = EXAMPLES.find(e => e.id === 'room-monitor')!, text = project.code[0].text, r = await nodeCompile(text, 'uno'); if (!r.ok) throw new Error('does not compile')
  const w = createWorld(project, r.program, { seed: 7 }), want = text.split('\n').findIndex(l => l.includes('delay(1000)')) + 1; let there = 0
  for (let i = 0; i < 100; i++) { w.run(w.cycle + HZ / 50); if (w.line === want) there++ }
  expect(there).toBeGreaterThan(90)
}, 60000)
