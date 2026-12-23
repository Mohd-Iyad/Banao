/** The same text with comments (and the insides of quotes, if asked) turned into spaces, so every position stays the same */
export function blank(text: string, quotes = false) {
  return text.replace(/\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?/g, m =>
    m[0] !== '/' && !quotes ? m : m.replace(/[^\n]/g, ' '))
}

/** First and last line (from 1) matching these pieces of code. Spacing does not matter; comments are only searched last. */
export function findLines(text: string, line: string, to?: string): [number, number] | null {
  const plain = (s: string) => s.replace(/\s+/g, ''), want = plain(line); if (!want) return null
  const raw = text.split('\n').map(plain), clean = blank(text).split('\n').map(plain)
  const look = (piece: string, from: number) => { const i = clean.findIndex((l, n) => n >= from && l.includes(piece)); return i >= 0 ? i : raw.findIndex((l, n) => n >= from && l.includes(piece)) }
  const a = look(want, 0); if (a < 0) return null
  const b = to ? look(plain(to), a) : a
  return [a + 1, Math.max(a, b) + 1]
}

/** The smallest single change that turns one text into the other */
export function difference(a: string, b: string) {
  let from = 0, end = 0; const most = Math.min(a.length, b.length)
  while (from < most && a[from] === b[from]) from++
  while (end < most - from && a[a.length - 1 - end] === b[b.length - 1 - end]) end++
  return { from, to: a.length - end, insert: b.slice(from, b.length - end), kept: from + end }
}

/** A } is there without its {, for example because the line with { was replaced. Then a new { needs no } of its own. */
export const spareBrace = (text: string) => { const code = blank(text, true); return code.split('}').length > code.split('{').length }

/** Typing } on an empty line just above a } that is already there, when every { has its }: gives the empty piece to skip, and where the cursor goes once it is gone: behind the }. */
export function overBrace(text: string, pos: number): { from: number; to: number; after: number } | null {
  const from = text.lastIndexOf('\n', pos - 1), stop = text.indexOf('\n', pos); if (from < 0 || stop < 0 || text.slice(from, stop).trim()) return null
  const gap = /^\s*(?=\})/.exec(text.slice(stop)), code = blank(text, true); if (!gap) return null
  let open = 0; for (const c of code) if (c === '{') open++; else if (c === '}') open--
  return open === 0 ? { from, to: stop, after: from + gap[0].length + 1 } : null
}

/** Code copied from a page with line numbers in front: the same code without them. Other text stays as it is. */
export function withoutNumbers(text: string): string {
  const lines = text.replace(/\r\n?/g, '\n').split('\n'), found = lines.map(l => /^[ \t]*(\d+)[.:|)]?(?: |\t|$)/.exec(l)), full = found.flatMap((m, i) => lines[i].trim() ? [{ m, i }] : [])
  if (full.length < 3 || full.some(({ m, i }) => !m || +m[1] - i !== +(full[0].m?.[1] ?? 0) - full[0].i) || full.every(({ m, i }) => lines[i].trim() === m![0].trim())) return text
  return lines.map((l, i) => found[i] ? l.slice(found[i]![0].length) : l).join('\n')
}
