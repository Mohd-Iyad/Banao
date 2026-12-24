// The list of names for the organiser's own program, and which of the finished certificates belongs to whom
export interface Person { id: string; name: string; email: string; phone: string; done: boolean }

/** A program for tables must read every value as text: never as a formula, and a phone number not as one large number */
const cell = (t: string) => { const s = /^[=+\-@\t\r]/.test(t) && !/^\+\d+ \d+$/.test(t) ? `'${t}` : t; return /[",;\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s }
const plainName = (t: string) => t.replace(/[\\/:*?"<>|.]+/g, ' ').replace(/\s+/g, ' ').trim()
/** Opens in Excel, Google Sheets and design programs. The first sign tells Excel that names may have any letters. */
export function namesFile(people: Person[]): string {
  const rows = people.map((p, i) => [String(i + 1), p.name, `${i + 1} ${plainName(p.name)}`, p.email, p.phone && `${p.phone.slice(0, 3)} ${p.phone.slice(3)}`, p.done ? 'Yes' : 'Not yet'])
  return `\uFEFF${[['Number', 'Name', 'File name', 'Email', 'WhatsApp', 'Finished'], ...rows].map(r => r.map(cell).join(',')).join('\r\n')}\r\n`
}

const words = (t: string) => t.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/(\p{N})(?=\p{L})|(\p{L})(?=\p{N})/gu, '$& ').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim().split(' ').filter(Boolean)
/** Words that programs put into file names by themselves */
const FILLER = new Set(['certificate', 'certificates', 'certificado', 'cert', 'page', 'slide', 'image', 'img', 'picture', 'copy', 'final', 'design', 'of', 'for', 'no'])
const has = (all: string[], some: string[]) => some.length > 0 && all.some((_, i) => some.every((w, k) => all[i + k] === w))

/** For each file the id of its student, or null when it is not clear: then the organiser chooses. Nobody gets two. */
export function match(files: string[], people: Person[]): (string | null)[] {
  const out: (string | null)[] = files.map(() => null), used = new Set<string>(), names = people.map(p => words(p.name))
  const stems = files.map(f => words(f.split(/[\\/]/).pop()!.replace(/\.[a-z0-9]{2,5}$/i, '')))
  const take = (i: number, k: number) => { const id = people[k].id; if (used.has(id)) return; used.add(id); out[i] = id }
  // Number and name together, as in the list: right even when two students have the same name
  stems.forEach((s, i) => { const k = Number(s[0]) - 1; if (/^\d+$/.test(s[0] ?? '') && people[k] && has(s.slice(1), names[k])) take(i, k) })
  // The name alone. The longest name wins, so that "Asha Khan" is not given to "Asha". A file that says nothing but the name goes first.
  const only = (s: string[], n: string[]) => s.every(w => n.includes(w) || FILLER.has(w))
  const best = stems.map((s, i) => { if (out[i]) return -1; const found = names.map((n, k) => ({ k, n })).filter(({ n }) => has(s, n)), long = Math.max(0, ...found.map(f => f.n.length)), top = found.filter(f => f.n.length === long); return top.length === 1 ? top[0].k : -1 })
  best.forEach((k, i) => { if (k >= 0 && only(stems[i], names[k])) take(i, k) })
  best.forEach((k, i) => { if (k >= 0 && !out[i] && best.filter(x => x === k).length === 1) take(i, k) })
  // Only a number, as many programs save them: 1.png, Slide2.png, certificate (3).png
  stems.forEach((s, i) => { if (out[i]) return; const n = s.filter(w => /^\d+$/.test(w)), rest = s.filter(w => !/^\d+$/.test(w)); if (n.length === 1 && rest.every(w => FILLER.has(w)) && people[Number(n[0]) - 1]) take(i, Number(n[0]) - 1) })
  return out
}
