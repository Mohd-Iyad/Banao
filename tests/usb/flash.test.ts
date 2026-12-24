// Uploading to a simulated Uno that runs Arduino's own starter programs
import { expect, it, vi } from 'vitest'
import type { Program } from '../../src/compiler/types'
import { nodeCompile } from '../../tools/precompile'
import { plug } from './board'
import { oldNano, some, uno, upload } from './uploading'

it('puts a compiled sketch on an Uno, checks it, and starts it', async () => {
  vi.useRealTimers()
  const r = await nodeCompile('void setup() {\n  pinMode(13, OUTPUT);\n}\nvoid loop() {\n  digitalWrite(13, HIGH);\n  delay(20);\n  digitalWrite(13, LOW);\n  delay(20);\n}\n'), { bytes } = (r as { program: Program }).program
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] })
  const board = uno()
  expect(await upload(board, bytes)).toMatchObject({ end: 'done', told: ['wake', 'write', 'check'], touched: true, open: false })
  expect(board.bytes.slice(0, bytes.length)).toEqual(bytes)
  board.run(300); expect(board.inStarter).toBe(false)
  let blinks = 0, was = board.led.pinState(5); for (let i = 0; i < 200; i++) { board.run(1); const is = board.led.pinState(5); if (is !== was) blinks++; was = is }
  expect(blinks).toBeGreaterThanOrEqual(9); expect(blinks).toBeLessThanOrEqual(11)
}, 60000)
it('finds the slower starter program of many Nanos', async () => {
  const board = oldNano(), p = some(700); expect(await upload(board, p)).toMatchObject({ end: 'done', open: false }); expect(board.bytes.slice(0, 700)).toEqual(p)
}, 60000)
it('uploads twice in a row, and the second program replaces the first', async () => {
  const board = uno(), port = plug(board); await upload(board, some(1000), undefined, port); const p = some(300).reverse()
  expect((await upload(board, p, undefined, port)).end).toBe('done'); expect(board.bytes.slice(0, 300)).toEqual(p); expect(board.bytes.slice(300, 384).every(b => b === 0xff)).toBe(true)
}, 60000)
it('a full Uno: every byte arrives, and the starter program stays whole', async () => {
  const board = uno(), before = board.bytes.slice(0x7e00), p = some(32256)
  expect((await upload(board, p)).end).toBe('done'); expect(board.bytes.slice(0, 32256)).toEqual(p); expect(board.bytes.slice(0x7e00)).toEqual(before)
}, 120000)
it('never writes over the bigger starter program', async () => {
  const board = oldNano(); expect(await upload(board, some(30721))).toMatchObject({ end: 'big', touched: false, open: false }); expect(board.pagesWritten).toBe(0)
}, 60000)
it('a sketch that talks all the time does not get in the way', async () => {
  const board = uno(), port = plug(board), talk = () => { if (!board.inStarter) board.heard(0x14) }
  expect((await upload(board, some(200), t => { talk(); if (t.phase === 'wake') for (let i = 0; i < 40; i++) setTimeout(() => board.heard(0x41), i * 5) }, port)).end).toBe('done')
}, 60000)
it('noise that breaks the stream while the board wakes up is no problem', async () => {
  expect((await upload(uno(), some(200), (t, port) => { if (t.phase === 'wake') setTimeout(() => port.noise(), 100) })).end).toBe('done')
}, 60000)
