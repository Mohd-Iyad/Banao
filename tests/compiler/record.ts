// node tests/compiler/record.ts: compile every mistake for real and keep what gcc says
import { writeFileSync } from 'node:fs'
import { rawCompile } from '../../tools/precompile.ts'
import { MISTAKES } from './mistakes.ts'
const out: Record<string, string> = {}
for (const m of MISTAKES) { const r = await rawCompile(m.code); out[m.id] = 'log' in r ? r.log : 'missing' in r ? `missing library: ${r.missing}` : '' }
writeFileSync(new URL('./fixtures/gcc.json', import.meta.url), JSON.stringify(out, null, 1) + '\n')
