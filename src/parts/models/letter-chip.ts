// The chip inside screens with lines of letters (HD44780): it keeps the letters, and takes orders and letters as 8 bits, or as two halves of 4.
const ROW = 0x40, WIDTH = 40
/** Letters that the screen has in other places than a computer does */
const OTHER: Record<number, string> = { 0x5c: '¥', 0x7e: '→', 0x7f: '←', 0xdf: '°', 0xff: '█', 0xa5: '·', 0xe4: 'µ', 0xf4: 'Ω' }

export function letterChip() {
  const ram = new Uint8Array(ROW + WIDTH), shapes = new Uint8Array(64)
  let started = false, wide = true, half = -1, at = 0, drawing = false, shown = false, step = 1, moves = false, left = 0
  const clear = () => { ram.fill(0x20); at = left = 0; step = 1 }
  const off = () => { clear(); shapes.fill(0); started = false; wide = true; half = -1; drawing = shown = moves = false }
  const next = (by: number) => { if (at === WIDTH - 1 && by > 0) at = ROW; else if (at === ROW + WIDTH - 1 && by > 0) at = 0; else if (at === 0 && by < 0) at = ROW + WIDTH - 1; else if (at === ROW && by < 0) at = WIDTH - 1; else at += by }
  const slide = (by: number) => { left = (left + by + WIDTH) % WIDTH }
  function obey(byte: number, text: boolean) {
    if (text) {
      if (drawing) { shapes[at & 63] = byte & 31; at = (at + 1) & 63 } else { if (at < ram.length) ram[at] = byte; next(step); if (moves) slide(step) }
    } else if (byte & 0x80) { const a = byte & 0x7f; at = a < WIDTH || (a >= ROW && a < ROW + WIDTH) ? a : 0; drawing = false }
    else if (byte & 0x40) { at = byte & 63; drawing = true }
    else if (byte & 0x20) { wide = !!(byte & 0x10); started = true }
    else if (byte & 0x10) { const by = byte & 4 ? 1 : -1; if (byte & 8) slide(-by); else next(by) }
    else if (byte & 8) shown = !!(byte & 4)
    else if (byte & 4) { step = byte & 2 ? 1 : -1; moves = !!(byte & 1) }
    else if (byte & 2) { at = left = 0; drawing = false }
    else if (byte & 1) { clear(); drawing = false }
  }
  const letter = (c: number) => c < 16 ? String.fromCharCode(0xe000 + (c & 7)) : OTHER[c] ?? (c >= 0x20 && c < 0x7e ? String.fromCharCode(c) : ' ')
  const row = (from: number, wide: number) => Array.from({ length: wide }, (_, i) => letter(ram[from + (left + i) % WIDTH])).join('')
  off()
  return {
    off,
    get started() { return started },
    /** What is on its 8 data wires. With only 4 connected, the upper half counts. */
    take(v: number, text: boolean) {
      if (wide) obey(v, text); else if (half < 0) half = v >> 4; else { const all = half << 4 | v >> 4; half = -1; obey(all, text) }
    },
    /** A screen with four lines goes on with lines 3 and 4 where lines 1 and 2 end */
    text: (wide = 16, lines = 2) => shown ? row(0, wide) + row(ROW, wide) + (lines > 2 ? row(wide, wide) + row(ROW + wide, wide) : '') : '',
    glyphs: () => [...shapes].map(v => v.toString(32)).join(''),
  }
}
