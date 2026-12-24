// A different certificate for each student: the names out, the finished pictures back in
import { useEffect, useRef, useState } from 'preact/hooks'
import type { Claim } from '../../server/classes'
import { MOST_SHEET } from '../../server/classes'
import { ask, type Klass, why } from './ask'
import { match, namesFile, type Person } from './names'
import { shrink } from './picture'
import type { Row } from './view'
import { kindOf, openZip } from './zip'

interface Item { file: string; src: string; to: string | null }
const PICTURE = 'Save it as a picture, PNG or JPG. Canva, PowerPoint and Google Slides can all do that.'

/** The numbers must stay those of the file that was downloaded, also when somebody joins later */
const key = (id: string) => `banao.names.${id}`
function inOrder(all: Row[], id: string): Row[] {
  let kept: string[] = []; try { kept = JSON.parse(localStorage.getItem(key(id)) ?? '[]') } catch { /* a fresh order then */ }
  const at = (r: Row) => { const i = kept.indexOf(r.id); return i < 0 ? kept.length : i }
  return [...all].sort((a, b) => at(a) - at(b) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
}

export function EachOwn({ of, token, all, claims, hold, setHold, given }: { of: Klass; token: string; all: Row[]; claims: Record<string, Claim>; hold: boolean; setHold: (v: boolean) => void; given: (id: string, c: Claim) => void }) {
  const [items, setItems] = useState<Item[]>([]), [state, setState] = useState(''), [no, setNo] = useState(''), [busy, setBusy] = useState(false), file = useRef<HTMLInputElement>(null), list = useRef<HTMLDivElement>(null), on = useRef(true)
  useEffect(() => { on.current = true; return () => { on.current = false } }, [])
  const rows = inOrder(all, of.id), nameOf = (r: Row) => claims[r.id]?.name ?? r.name, people: Person[] = rows.map(r => ({ id: r.id, name: nameOf(r), email: claims[r.id]?.email ?? '', phone: claims[r.id]?.phone ?? '', done: r.ticks === of.plan.ids.length }))
  const waiting = rows.filter(r => claims[r.id]?.sheet && !claims[r.id].code), ready = items.filter(i => i.to)
  const names = () => {
    try { localStorage.setItem(key(of.id), JSON.stringify(rows.map(r => r.id))) } catch { /* the names in the files are enough */ }
    const a = document.createElement('a'), url = URL.createObjectURL(new Blob([namesFile(people)], { type: 'text/csv;charset=utf-8' }))
    a.href = url; a.download = `${(of.plan.title || 'Class').replace(/[\\/:*?"<>|.]+/g, ' ').trim()} names.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 10_000)
  }
  const pick = async (files: File[]) => {
    if (!files.length) return
    setBusy(true); setNo(''); setState('Reading the files...'); const bad: string[] = [], got: { file: string; src: string }[] = []
    const found = (await Promise.all(files.map(async f => {
      if (!/\.zip$/i.test(f.name)) return [{ name: f.name, read: async () => f as Blob }]
      try { return await openZip(f) } catch { bad.push(f.name); return [] }
    }))).flat()
    for (const [i, f] of found.entries()) {
      if (!on.current) return
      setState(`Reading ${i + 1} of ${found.length}...`)
      try { const src = kindOf(f.name) ? await shrink(await f.read(), MOST_SHEET) : null; if (src) got.push({ file: f.name.split(/[\\/]/).pop()!, src }); else bad.push(f.name.split(/[\\/]/).pop()!) } catch { bad.push(f.name.split(/[\\/]/).pop()!) }
    }
    if (!on.current) return
    // Files that were chosen before stay, so that a missing one can be added
    const both = [...items.filter(o => !got.some(g => g.file === o.file)).map(o => ({ ...o })), ...got.map(g => ({ ...g, to: null as string | null }))]
    const free = people.map(p => both.some(o => o.to === p.id) ? { ...p, name: '' } : p), open = both.filter(o => !o.to), to = match(open.map(o => o.file), free)
    open.forEach((o, i) => { if (!both.some(x => x.to === to[i])) o.to = to[i] })
    setItems(both); setBusy(false); setState('')
    if (bad.length) setNo(`${bad.length === 1 ? 'This file cannot be used' : `${bad.length} files cannot be used`}: ${bad.slice(0, 4).join(', ')}${bad.length > 4 ? ' and more' : ''}. ${PICTURE}`)
    else if (!got.length) setNo(`There is no picture in it. ${PICTURE}`)
    if (got.length) requestAnimationFrame(() => list.current?.scrollIntoView({ block: 'nearest' }))
  }
  const send = async () => {
    setBusy(true); setNo(''); const todo = [...ready]; let done = 0, error = ''
    for (const i of todo) {
      setState(`Sending ${done + 1} of ${todo.length}...`)
      const r = await ask('sheet', { token, id: of.id, student: i.to!, src: i.src }); if (!on.current) return
      if (!r.ok) { error = r.error; if (r.error === 'who') { setItems(all => all.map(x => x.file === i.file ? { ...x, to: null } : x)); continue } break }
      done++; given(i.to!, r.claim); setItems(all => all.filter(x => x.file !== i.file))
    }
    setBusy(false); setState(done ? `${done === 1 ? 'One certificate is' : `${done} certificates are`} in place.` : '')
    if (error) setNo(error === 'who' ? 'Some students are no longer in the class. Choose somebody else for their files.' : `${why(error)} The files that are left are still here.`)
  }
  const choose = (k: number, id: string) => setItems(all => all.map((x, i) => i === k ? { ...x, to: id || null } : x.to === id ? { ...x, to: null } : x))
  return <div class="each"><h4>Your own certificate for each student</h4>
    <p>For when you make them yourself, for example in Canva or PowerPoint, with every name already on its own certificate.</p>
    <ol>
      <li><b>Get the names</b><p>A table for Excel, with a number, a name and a file name for each student.</p><button type="button" class="btn" disabled={!rows.length} onClick={names}>Download the names</button></li>
      <li><b>Make the certificates</b><p>Use your own program. Save each one as a picture, PNG or JPG. Give the file the name or the number of the student, like <i>Asha.png</i> or <i>1.png</i>.</p></li>
      <li><b>Bring them back</b><p>Choose one ZIP file, or as many pictures as you like. You check every name before anything is given.</p>
        <button type="button" class={`btn${items.length ? '' : ' main'}`} disabled={busy || !rows.length} onClick={() => file.current!.click()}>{items.length ? 'Add more files' : 'Choose the certificates'}</button>
        <input ref={file} type="file" multiple accept=".zip,application/zip,image/png,image/jpeg,image/webp" hidden onChange={e => { const f = [...e.currentTarget.files ?? []]; e.currentTarget.value = ''; void pick(f) }} /></li>
    </ol>
    {!rows.length && <p class="each-say">The names show up when students join.</p>}
    <p class="each-say" role="status">{state}</p>{no && <p class="live-no" role="alert">{no}</p>}
    {items.length > 0 && <div class="each-check" ref={list}><h4>Is every certificate with the right student?</h4>
      <p>{ready.length === items.length ? 'Look at each picture once. Change the name under it if it is wrong.' : `${items.length - ready.length} of ${items.length} ${items.length - ready.length === 1 ? 'has' : 'have'} no student yet. Choose the name under the picture.`}</p>
      <ul>{items.map((i, k) => <li key={i.file} class={i.to ? '' : 'open'}><img src={i.src} alt={`Certificate ${i.file}`} /><small>{i.file}</small>
        <select aria-label={`Student for ${i.file}`} disabled={busy} value={i.to ?? ''} onChange={e => choose(k, e.currentTarget.value)}><option value="">Choose a student</option>{rows.map((r, n) => <option key={r.id} value={r.id}>{n + 1}. {nameOf(r)}</option>)}</select></li>)}</ul>
      <div class="certs-do"><button type="button" class="btn main" disabled={busy || !ready.length} onClick={send}>{ready.length === 1 ? 'Give this certificate' : `Give these ${ready.length} certificates`}</button><button type="button" class="btn" disabled={busy} onClick={() => { setItems([]); setNo('') }}>Remove the files</button></div></div>}
    {waiting.length > 0 && <p class="each-say">Kept until they finish all the lessons: <b>{waiting.map(nameOf).join(', ')}</b>.</p>}
    {!hold && rows.length > 0 && <p class="each-hold"><span>Students who finish now get the usual certificate at once. Yours takes its place when you bring it.</span><button type="button" class="btn" onClick={() => setHold(true)}>Let them wait for mine</button></p>}
  </div>
}
