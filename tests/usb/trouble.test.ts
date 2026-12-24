// Everything that can go wrong with a real board and its cable
import { expect, it } from 'vitest'
import { otherBoard } from '../../src/usb/port'
import { plug } from './board'
import { some, uno, upload } from './uploading'

it('says when no board answers, and lets go of the port', async () => {
  const board = uno(); board.bytes.fill(0xff); const r = await upload(board, some(200)); expect(r).toMatchObject({ end: 'silent', touched: false, open: false }); expect(r.seconds).toBeLessThan(12)
}, 60000)
it('says when another program holds the port', async () => { const board = uno(), port = plug(board); port.taken = true; expect(await upload(board, some(200), undefined, port)).toMatchObject({ end: 'busy', touched: false }) })
it('says when the cable comes out, before and while writing', async () => {
  expect(await upload(uno(), some(200), (t, port) => { if (t.phase === 'wake') setTimeout(() => port.unplug(), 300) })).toMatchObject({ end: 'gone', touched: false })
  expect(await upload(uno(), some(2000), (t, port) => { if (t.phase === 'write' && t.part > .5) port.unplug() })).toMatchObject({ end: 'gone', touched: true })
}, 60000)
it('says when the board stops halfway', async () => {
  const board = uno(); expect(await upload(board, some(2000), t => { if (t.phase === 'write' && t.part > .5) board.heard = () => {} })).toMatchObject({ end: 'lost', touched: true, open: false })
}, 60000)
it('finds a byte that did not stay', async () => { const board = uno(); board.broken = 257; expect(await upload(board, some(600).fill(0xff))).toMatchObject({ end: 'differs', touched: true, open: false }) }, 60000)
it('refuses another chip before anything is written', async () => {
  // The starter program answers with the three numbers of its chip: ldi r24, 0x0F
  const board = uno(), at = board.flash.findIndex((w, i) => i >= 0x3f00 && w === 0xe08f); expect(at).toBeGreaterThan(0); board.flash[at] = 0xe086
  expect(await upload(board, some(200))).toMatchObject({ end: 'chip', touched: false, open: false }); expect(board.pagesWritten).toBe(0)
}, 60000)
it('stops when asked, and the next upload works', async () => {
  const board = uno(), port = plug(board); expect(await upload(board, some(2000), (t, _, stop) => { if (t.phase === 'write' && t.part > .3) stop.abort() }, port)).toMatchObject({ end: 'stopped', touched: true, open: false })
  expect((await upload(board, some(200), undefined, port)).end).toBe('done')
}, 60000)
it('knows boards that need another way', () => {
  const is = (usbVendorId: number, usbProductId: number) => otherBoard(plug(uno(), { usbVendorId, usbProductId }))
  expect([is(0x2341, 0x43), is(0x1a86, 0x7523), is(0x2341, 0x42), is(0x2341, 0x1002)]).toEqual([null, null, 'Arduino Mega', 'Uno R4'])
})
