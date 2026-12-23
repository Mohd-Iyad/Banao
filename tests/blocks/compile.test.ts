// Whatever is put together from blocks has to compile, so here are all blocks, in all places they fit, through the real compiler.
import { expect, it } from 'vitest'
import type { BoardType } from '../../src/compiler/boards'
import { generate } from '../../src/blocks/generate'
import { blink, emptyBlocks } from '../../src/blocks/starter'
import type { Saved } from '../../src/blocks/defs'
import type { Workspace } from '../../src/blocks/clean'
import { nodeCompile } from '../../tools/precompile'
import { goes, inside, make, places, sketch, STEPS, VALUES } from './helpers'

async function builds(ws: Workspace, board: BoardType) {
  const { code } = generate(ws, board), r = await nodeCompile(code, board), rows = code.split('\n')
  expect(r.ok ? [] : r.problems.slice(0, 8).map(p => `${p.title} | ${rows[p.line - 1]} | ${p.raw}`)).toEqual([])
  return r.ok ? r.warnings ?? [] : []
}
const print = (v: Saved) => make('serial_line', 'uno', {}, { VALUE: v })
const holdsText = (type: string) => type === 'text' || type === 'join'

for (const board of ['uno', 'nano', 'mega', 'esp32', 'esp8266'] as const) it(`every block on ${board}`, async () => {
  const steps = STEPS.map(d => make(d.type, board)), values = VALUES.map(d => print(make(d.type, board)))
  // Screens fill most of the memory of a small board, so they get a sketch of their own there
  const screen = (b: Saved) => /^(lcd|oled)/.test(b.type), small = board === 'uno' || board === 'nano'
  for (const part of small ? [steps.filter(b => !screen(b)), steps.filter(screen), values] : [[...steps, ...values]]) expect((await builds(sketch(part, [make('var_set')]), board)).map(w => w.title)).toEqual([])
}, 60_000)

it('every value in every place where it fits', async () => {
  const steps: Saved[] = []
  for (const d of [...STEPS, ...VALUES]) for (const a of places(d)) for (const v of VALUES) if (goes(v, a)) { const b = make(d.type, 'mega', {}, { [a.name]: make(v.type, 'mega') }); steps.push(d.gives ? print(b) : b) }
  expect(steps.length).toBeGreaterThan(500)
  await builds(sketch(steps), 'mega')
}, 120_000)

it('values in values, and every sign with every kind of number', async () => {
  const kinds = [make('number', 'mega', { NUM: -3 }), make('number', 'mega', { NUM: 2.5 }), make('number', 'mega', { NUM: 100000 }), make('var_get', 'mega', { VAR: { id: 'v1' } }), make('var_get', 'mega', { VAR: { id: 'v2' } }), make('pin_measure', 'mega'), make('clock'), make('temperature', 'mega'), make('random')], steps: Saved[] = [make('var_set', 'mega', { VAR: { id: 'v2' } }, { VALUE: make('truth') })]
  for (const A of kinds) for (const B of kinds) {
    for (const OP of ['+', '-', '*', '/']) steps.push(print(make('sum', 'mega', { OP }, { A, B: make('sum', 'mega', { OP: '-' }, { A: B, B: A }) })))
    steps.push(print(make('rest', 'mega', {}, { A, B })), print(make('join', 'mega', {}, { A, B: make('join', 'mega', {}, { A: B, B: make('compare', 'mega', {}, { A, B }) }) })), print(make('keep', 'mega', {}, { VALUE: A, LOW: B })), make('count_with', 'mega', {}, { FROM: A, TO: B }), make('repeat', 'mega', {}, { TIMES: A }))
  }
  await builds(sketch(steps), 'mega'); await builds(sketch(steps.slice(0, 200)), 'esp32')
}, 120_000)

it('variables of every type, strange names and nasty text', async () => {
  const names = ['int', 'class', 'LED', 'B1', 'SP', 'PORTB', 'index', 'time', 'min', 'max', 'constrain', 'abs', 'map', 'delay', 'setup', 'loop', 'Serial', 'Servo', 'lcd', 'display', 'dht4', 'servo9', 'i', 'j', 'last', 'read distance', 'keep between', 'show on lcd', 'text', 'row', 'echo', 'número', 'счёт', '9 lives', '', '—', 'String', 'byte', 'HIGH', 'true', 'and', 'input', 'output', 'F', 'PI', 'EEPROM', 'y1', 'random', 'round', 'u8', 'word']
  const vars = names.map((name, i) => ({ id: `n${i}`, name })), kinds = [make('truth'), make('number', 'mega', { NUM: 3 }), make('number', 'mega', { NUM: 2.5 }), make('clock')], at = (i: number) => ({ VAR: { id: `n${i}` } })
  const nasty = ['"', '\\', '\\"', '"); while(1); ("', '/* ', '// ', '*/', '??/', '%s %n', "'", 'ünï °C 😀', '\n', '\t\r\n', '\u0000', '{', '}', '#include <x>', 'a'.repeat(300), '\\x41g', '\\'].map(TEXT => make('text', 'mega', { TEXT }))
  await builds(sketch([
    ...vars.map((_, i) => make('var_set', 'mega', at(i), { VALUE: kinds[i % 4] })), ...vars.map((_, i) => make('count_with', 'mega', at(i))), ...vars.map((_, i) => make('var_change', 'mega', at(i))), ...vars.map((_, i) => print(make('var_get', 'mega', at(i)))),
    ...nasty.flatMap(t => [print(t), print(make('join', 'mega', {}, { A: t, B: t })), make('lcd', 'mega', {}, { TEXT: t }), make('oled', 'mega', {}, { TEXT: t }), make('serial_value', 'mega', { NAME: t.fields!.TEXT })]),
    make('servo', 'mega'), print(make('temperature', 'mega')), print(make('distance', 'mega')), print(make('keep', 'mega', {}, { VALUE: make('random') })), print(make('round', 'mega', {}, { A: make('random') })), inside('repeat', 'DO', [inside('repeat', 'DO', [make('repeat')])]),
  ], [], vars), 'mega')
}, 120_000)

it('the starters, on every board', async () => { for (const b of ['uno', 'nano', 'mega', 'esp32', 'esp8266'] as const) { await builds(blink(b), b); await builds(emptyBlocks(), b) } }, 60_000)
