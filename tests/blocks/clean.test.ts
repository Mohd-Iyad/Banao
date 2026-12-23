import { describe, expect, it } from 'vitest'
import { readBlocks } from '../../src/blocks/clean'
import { COLOURS, DEFS, DRAWERS } from '../../src/blocks/defs'
import { generate } from '../../src/blocks/generate'
import { isPin, pinsFor, type PinJob, usualPin } from '../../src/blocks/pins'
import { mark, standing } from '../../src/blocks/standing'
import { blink } from '../../src/blocks/starter'
import { SPECS } from '../../src/sim/board/specs'
import { emptyProject, type Project } from '../../src/model/types'
import { fromFile, toFile } from '../../src/save/file'
import { make, sketch } from './helpers'

const text = (v: unknown) => JSON.stringify(v)
describe('broken blocks', () => {
  const good = () => JSON.parse(text(sketch([make('pin_set'), make('var_set')]))), spoil = (f: (w: ReturnType<typeof good>) => void) => { const w = good(); f(w); return readBlocks(text(w)) }
  it('reads good ones, and gives the same code', () => { const ws = sketch([make('pin_set'), make('var_set')]); expect(generate(readBlocks(text(ws))!, 'uno')).toEqual(generate(ws, 'uno')) })
  it('refuses what it does not know, without an error', () => {
    for (const t of ['', '{', 'null', '[]', '7', '"x"', '{"blocks":7}', '{"blocks":{"blocks":{}}}', '{"blocks":{"blocks":[null]}}', '{"blocks":{"blocks":[{"type":"__proto__"}]}}', '{"blocks":{"blocks":[{"type":"constructor"}]}}', '{"blocks":{"blocks":[]},"variables":{}}']) expect(readBlocks(t), t).toBeNull()
    expect(spoil(w => { w.blocks.blocks[1].next.block.type = 'laser' })).toBeNull()
    expect(spoil(w => { w.blocks.blocks[1].next.block.fields.PIN = '13); system(' })).toBeNull()
    expect(spoil(w => { w.blocks.blocks[1].next.block.fields.STATE = 'MAYBE' })).toBeNull()
    expect(spoil(w => { w.variables = [] })).toBeNull()
    expect(spoil(w => { w.blocks.blocks.push(w.blocks.blocks[0]) })).toBeNull()
  })
  it('is not stopped by very deep blocks', () => {
    const deep = `${'{"type":"opposite","inputs":{"A":{"block":'.repeat(3000)}{"type":"truth"}${'}}}'.repeat(3000)}`
    expect(readBlocks(`{"blocks":{"blocks":[${deep}]}}`)).toBeNull(); expect(readBlocks('['.repeat(200_000))).toBeNull()
  })
  it('leaves out settings that could change the page', () => {
    const ws = spoil(w => { Object.assign(w.blocks.blocks[1], { icons: { comment: { text: 'x' } }, extraState: '<x/>', data: 'x', movable: false }); w.workspaceComments = [{}] })!
    expect(text(ws)).not.toMatch(/icons|extraState|movable|Comments/)
  })
  it('always has both hats', () => { expect(readBlocks('{}')!.blocks.blocks.map(b => b.type)).toEqual(['start', 'forever']) })
})

describe('blocks and code', () => {
  const made = generate(blink('uno'), 'uno').code, p = (code: string, blocks?: string): Project => ({ ...emptyProject(), code: [{ name: 'sketch.ino', text: code }], ...(blocks && { blocks }) }), saved = text({ ...blink('uno'), made: mark(made) })
  it('knows whether somebody typed', () => {
    expect(standing(emptyProject())).toBe('ready'); expect(standing(p(made, saved))).toBe('ready'); expect(standing(p(made.replaceAll('\n', '\r\n'), saved))).toBe('ready'); expect(standing(p('', saved))).toBe('typed')
    expect(standing(p(made.replace('1000', '200'), saved))).toBe('typed'); expect(standing(p(made))).toBe('other'); expect(standing(p(made, '{broken'))).toBe('typed'); expect(standing(p(made, 'null'))).toBe('typed')
  })
  it('comes back from a file', () => { const r = fromFile(toFile(p(made, saved))); expect(r.ok && standing(r.project)).toBe('ready'); expect(r.ok && readBlocks(r.project.blocks!)).toEqual(readBlocks(saved)) })
  it('comes back from a file with strange letters in the text', () => {
    const ws = sketch([make('serial_line', 'uno', {}, { VALUE: make('text', 'uno', { TEXT: 'a\u202Eb \uD800 "°" 😀' }) })]), code = generate(ws, 'uno').code, r = fromFile(toFile(p(code, text({ ...ws, made: mark(code) }))))
    expect(r.ok && standing(r.project)).toBe('ready')
  })
})

describe('lists', () => {
  it('has every block in a drawer', () => { const all = new Set(DRAWERS.flatMap(d => d[1])); for (const d of DEFS) if (!d.hat && !d.type.startsWith('var_') && !['level', 'angle'].includes(d.type)) expect(all.has(d.type), d.type).toBe(true) })
  it('offers pins that the board has, and the usual ones are among them', () => {
    for (const board of Object.keys(SPECS) as (keyof typeof SPECS)[]) {
      for (const job of ['out', 'read', 'press', 'dim', 'measure'] as PinJob[]) { const list = pinsFor(board, job); expect(list.length).toBeGreaterThan(0); for (const x of list) { expect(isPin(x), x).toBe(true); expect(SPECS[board].pins).toContain(x) } }
      for (const d of DEFS) for (const a of d.args) if (a.type === 'field_pin') expect(pinsFor(board, a.job), `${board} ${d.type}`).toContain(usualPin(board, a.use))
    }
  })
  it('has white words that can be read on every colour', () => {
    const light = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0)
    for (const [name, main, dark] of Object.values(COLOURS)) for (const c of [main, dark]) expect(1.05 / (light(c) + 0.05), `${name} ${c}`).toBeGreaterThanOrEqual(4.5)
  })
})
