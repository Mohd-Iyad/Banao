// Codes for the organiser page. They work on the live site after the next publish.
//   npm run codes -- 5 "Science fair"            five new codes, with a note for yourself
//   npm run codes -- 5 "Science fair" 2027-01-30 the same, working until that day
//   npm run codes -- stop ABCDE-23456            this code stops working
//   npm run codes                                shows all of them
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { randomInt } from 'node:crypto'
import { type Entry, fingerprint, LENGTH, LETTERS, pretty, tidy } from '../src/organise/access.ts'

const LIST = new URL('../src/organise/codes.json', import.meta.url), MINE = new URL('../organiser-codes.csv', import.meta.url)
const read = (): Entry[] => JSON.parse(readFileSync(LIST, 'utf8')), write = (l: Entry[]) => writeFileSync(LIST, JSON.stringify(l, null, 2) + '\n')
const [what, note = '', until] = process.argv.slice(2)
if (!existsSync(MINE)) writeFileSync(MINE, 'code,note,until,made\n')

if (!what) console.log(readFileSync(MINE, 'utf8'))
else if (what === 'stop') {
  const print = await fingerprint(note), list = read(), left = list.filter(e => e.print !== print)
  if (left.length === list.length) { console.error('That code is not on the list.'); process.exit(1) }
  write(left); appendFileSync(MINE, `${pretty(tidy(note))},stopped,,${new Date().toISOString().slice(0, 10)}\n`); console.log('Stopped. Publish Banao to make it count on the live site.')
} else {
  const n = Number(what); if (!(n >= 1 && n <= 100) || until && !/^\d{4}-\d\d-\d\d$/.test(until)) { console.error('Say how many, from 1 to 100, then a note, then a day like 2027-01-30.'); process.exit(1) }
  const list = read()
  for (let i = 0; i < n; i++) {
    const code = Array.from({ length: LENGTH }, () => LETTERS[randomInt(LETTERS.length)]).join('')
    list.push({ print: await fingerprint(code), ...(until && { until }) }); appendFileSync(MINE, `${pretty(code)},"${note.replaceAll('"', "'")}",${until ?? ''},${new Date().toISOString().slice(0, 10)}\n`); console.log(pretty(code))
  }
  write(list); console.log('Publish Banao to make them work on the live site.')
}
