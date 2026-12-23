// node tests/sim/record.ts: compile the test programs with the real compiler
import { mkdirSync, writeFileSync } from 'node:fs'
import { nodeCompile } from '../../tools/precompile.ts'
import { pack } from '../../src/compiler/ready.ts'
import { SKETCHES } from './sketches.ts'

const out: Record<string, unknown> = {}
for (const [name, code] of Object.entries(SKETCHES)) { const r = await nodeCompile(code); if (!r.ok) throw new Error(`${name}: ${JSON.stringify(r.problems)}`); out[name] = pack(name, r.program) }
mkdirSync(new URL('./fixtures/', import.meta.url), { recursive: true })
writeFileSync(new URL('./fixtures/programs.json', import.meta.url), JSON.stringify(out))
