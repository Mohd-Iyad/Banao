// Display digits as one path, so a reading can change by changing one attribute.
const BARS: Record<string, (w: number, h: number) => string> = {
  a: w => `M1.5 0h${w - 3}`, g: (w, h) => `M1.5 ${h / 2}h${w - 3}`, d: (w, h) => `M1.5 ${h}h${w - 3}`,
  f: (_w, h) => `M0 1.5v${h / 2 - 3}`, b: (w, h) => `M${w} 1.5v${h / 2 - 3}`, e: (_w, h) => `M0 ${h / 2 + 1.5}v${h / 2 - 3}`, c: (w, h) => `M${w} ${h / 2 + 1.5}v${h / 2 - 3}`,
}
const LIT: Record<string, string> = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', '-': 'g' }

export function digits(s: string, x: number, y: number, h: number): string {
  const w = h * .55; let out = ''
  for (const ch of s) {
    if (ch === '.') { out += `M${(x - 1.5).toFixed(2)} ${y + h}h.01`; x += 4; continue }
    for (const bar of LIT[ch] ?? '') out += BARS[bar](w, h).replace(/^M(\S+) (\S+?)([hv])/, (_m, a, b, d) => `M${(x + +a).toFixed(2)} ${(y + +b).toFixed(2)}${d}`)
    x += w + 6
  }
  return out
}
