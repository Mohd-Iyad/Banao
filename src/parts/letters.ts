// The letters of the two-line screen, 5 dots wide and 7 high, as strokes that the drawing and the 3D view share.
/** Two hex digits for each of the 5 columns, lowest bit at the top. From space to ~ */
export const FONT = '000000000000005F00000007000700147F147F14242A7F2A12231308646236495620500000070000001C2241000041221C002A1C7F1C2A08083E08080050300000080808080800606000002010080402' +
  '3E5149453E00427F400042615149462141454B311814127F1027454545393C4A49493001710905033649494936064949291E003636000000563600000814224100141414141400412214080201510906' +
  '324979413E7E1111117E7F494949363E414141227F4141221C7F494949417F090909013E4149497A7F0808087F00417F41002040413F017F081422417F404040407F020C027F7F0408107F3E4141413E' +
  '7F090909063E4151215E7F09192946464949493101017F01013F4040403F1F2040201F3F4038403F631408146307087008076151494543007F41410002040810200041417F0004020102044040404040' +
  '0001020400205454547F7F484444383844444420384444487F3854545418087E0901020C5252523E7F0804047800447D40002040443D007F1028440000417F40007C041804787C0804047838444444387C14141408' +
  '081414187C7C080404084854545420043F4440203C4040207C1C2040201C3C4030403C44281028440C5050503C4464544C44000836410000007F000000413608001008081008'
const SPECIAL: Record<string, string> = { '°': '0007050700', '→': '08082A1C08', '←': '081C2A0808', '█': '7F7F7F7F7F' }
const columns = (hex: string) => Array.from({ length: 5 }, (_, i) => parseInt(hex.slice(i * 2, i * 2 + 2), 16) || 0)

/** 8 rows of 5 dots; the highest bit is on the left */
function rowsOf(ch: string, glyphs: string): number[] {
  const own = ch.charCodeAt(0) - 0xe000
  if (own >= 0 && own < 8) return Array.from({ length: 8 }, (_, r) => parseInt(glyphs[own * 8 + r] ?? '0', 32) || 0)
  const n = ch.charCodeAt(0) - 32, c = columns(SPECIAL[ch] ?? FONT.slice(n * 10, n * 10 + 10))
  return Array.from({ length: 8 }, (_, r) => c.reduce((row, col, i) => row | (col >> r & 1) << (4 - i), 0))
}

/** Distance between two dots, and between two letters, in drawing units */
export const DOT = { x: 2.1, y: 2.6, size: 2 }, LETTER = { x: DOT.x * 6, y: DOT.y * 8 + 4 }
/** Lines of letters as one path: "M x y h length" for each run of dots. x and y: the middle of the first dot. `wide`: letters on a line. */
export function letters(text: string, glyphs: string, x: number, y: number, wide = 16, scale = 1, lines = 2): string {
  let out = ''
  for (let i = 0; i < Math.min(wide * lines, text.length); i++) if (text[i] !== ' ') {
    const x0 = x + i % wide * LETTER.x * scale, y0 = y + Math.floor(i / wide) * LETTER.y * scale
    rowsOf(text[i], glyphs).forEach((row, r) => {
      for (let c = 0; c < 5; c++) if (row >> (4 - c) & 1) {
        const from = c; while (c < 4 && row >> (3 - c) & 1) c++
        out += `M${(x0 + from * DOT.x * scale).toFixed(1)} ${(y0 + r * DOT.y * scale).toFixed(1)}h${((c - from) * DOT.x * scale).toFixed(1)}`
      }
    })
  }
  return out
}

/** A screen of dots, such as the OLED with 128 by 64. `dots` has one letter for every 8 dots under each other, `wide` for a row: 256 + the byte. */
export function dots(dots: string, x: number, y: number, wide = 128, high = 64, size = 1): string {
  let out = ''
  if (dots.length === wide * high / 8) for (let r = 0; r < high; r++) for (let c = 0; c < wide; c++) {
    const on = (i: number) => dots.charCodeAt((r >> 3) * wide + i) >> (r & 7) & 1; if (!on(c)) continue
    const from = c; while (c < wide - 1 && on(c + 1)) c++
    out += size === 1 ? `M${x + from + .5} ${y + r + .5}h${c - from}` : `M${(x + (from + .5) * size).toFixed(1)} ${(y + (r + .5) * size).toFixed(1)}h${((c - from) * size).toFixed(1)}`
  }
  return out
}
