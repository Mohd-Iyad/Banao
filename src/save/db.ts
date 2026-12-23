// Projects in the browser's own database. `projects` has one small card for each; `versions` has the files, newest number last.
export interface Picture {
  /** Part boxes: four corners each, and the kind of part */
  parts: { at: [number, number][]; group: string }[]
  wires: { at: [number, number][]; color: string }[]
}
export interface Card { id: string; name: string; changed: number; /** A new random mark for every write, to notice when another tab wrote */ mark: string; n: number; picture: Picture; /** Made because the project was open in two tabs */ copy?: boolean }
export interface Version { id: string; n: number; since: number; time: number; text: string }

/** Older versions kept beside the newest one */
export const KEEP = 10
/** Changes closer together than this share a version */
const APART = 120_000

const done = <T>(r: IDBRequest<T>) => new Promise<T>((yes, no) => { r.onsuccess = () => yes(r.result); r.onerror = () => no(r.error) })
const newest = (id: string, n = Infinity) => IDBKeyRange.bound([id, 0], [id, n])

let db: Promise<IDBDatabase> | null = null, live: IDBDatabase | null = null
export function open(): Promise<IDBDatabase> {
  return db ??= new Promise<IDBDatabase>((yes, no) => {
    const r = indexedDB.open('banao', 1), slow = setTimeout(() => no(new Error('The browser did not answer')), 5000)
    r.onupgradeneeded = () => { r.result.createObjectStore('projects', { keyPath: 'id' }); r.result.createObjectStore('versions', { keyPath: ['id', 'n'] }) }
    r.onsuccess = () => { clearTimeout(slow); const d = r.result; d.onversionchange = () => { d.close(); db = live = null }; d.onclose = () => { db = live = null }; live = d; yes(d) }
    r.onerror = () => { clearTimeout(slow); no(r.error) }
  }).catch(e => { db = null; throw e })
}
async function use<T>(mode: IDBTransactionMode, work: (projects: IDBObjectStore, versions: IDBObjectStore) => Promise<T>, on?: IDBDatabase): Promise<T> {
  const tx = (on ?? await open()).transaction(['projects', 'versions'], mode)
  const end = new Promise<void>((yes, no) => { tx.oncomplete = () => yes(); tx.onabort = () => no(tx.error ?? new Error('Stopped')) })
  end.catch(() => {})
  let out: T
  try { out = await work(tx.objectStore('projects'), tx.objectStore('versions')) } catch (e) { try { tx.abort() } catch { /* already over */ } throw e }
  await end
  return out
}

export interface Work { id: string; /** Newest version number this tab knows of */ n: number; /** Marks this tab has read or written. Any other mark on the card is from another tab. */ marks: string[]; /** Start a new version, whatever the time */ fresh: boolean; copy: boolean }
export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(10)), b => (b % 36).toString(36)).join('')

/** Writes a project. If another tab changed it since we last looked, ours becomes a separate copy, so neither is lost. */
interface Content { name: string; text: string; picture: Picture; changed: boolean }
export function put(w: Work, mark: string, p: Content, now = Date.now()): Promise<Work> {
  return use('readwrite', async (projects, versions) => {
    let { id, copy } = w, old = await done<Card | undefined>(projects.get(id))
    if (old && !w.marks.includes(old.mark)) { id = newId(); copy = true; old = undefined }
    const last = old && await done<Version | undefined>(versions.get([id, old.n]))
    const next = !last || (p.changed && (w.fresh || now - last.since > APART)), n = (old?.n ?? 0) + (next ? 1 : 0)
    versions.put({ id, n, since: next ? now : last.since, time: p.changed || !last ? now : last.time, text: p.text } satisfies Version)
    if (next && n > KEEP + 1) versions.delete(newest(id, n - KEEP - 1))
    projects.put({ id, name: p.name, changed: p.changed || !old ? now : old.changed, mark, n, picture: p.picture, ...(copy && { copy }) } satisfies Card)
    return { id, n, marks: [mark], copy, fresh: w.fresh && !next }
  })
}
/** For a page that is closing: there is no time to read first, so this always adds a version. It fails, and changes nothing, if another tab was faster. */
export function putLast(w: Work, mark: string, p: Content, now = Date.now()): Promise<Work> {
  if (!live) return put(w, mark, p, now)
  const { id, copy } = w, n = w.n + 1
  return use('readwrite', async (projects, versions) => {
    versions.add({ id, n, since: now, time: now, text: p.text } satisfies Version)
    if (n > KEEP + 1) versions.delete(newest(id, n - KEEP - 1))
    projects.put({ id, name: p.name, changed: now, mark, n, picture: p.picture, ...(copy && { copy }) } satisfies Card)
    return { id, n, marks: [mark], copy, fresh: false }
  }, live)
}
export const cards = () => use('readonly', async projects => (await done<Card[]>(projects.getAll())).sort((a, b) => b.changed - a.changed))
export const versions = (id: string) => use('readonly', async (_, v) => (await done<Version[]>(v.getAll(newest(id)))).reverse())
export const get = (id: string) => use('readonly', async (projects, v) => {
  const card = await done<Card | undefined>(projects.get(id)), row = card && await done<Version | undefined>(v.get([id, card.n]))
  return card && row ? { card, text: row.text } : null
})
export const rename = (id: string, name: string, change: (text: string) => string) => use('readwrite', async (projects, v) => {
  const card = await done<Card | undefined>(projects.get(id)), row = card && await done<Version | undefined>(v.get([id, card.n])); if (!card || !row) return
  projects.put({ ...card, name }); v.put({ ...row, text: change(row.text) })
})
/** Makes an older version the newest one. The one that was newest is kept as a version. */
export const goBack = (id: string, n: number) => use('readwrite', async (projects, v) => {
  const card = await done<Card | undefined>(projects.get(id)), row = await done<Version | undefined>(v.get([id, n])); if (!card || !row) return
  const next = card.n + 1, now = Date.now()
  v.put({ id, n: next, since: now, time: now, text: row.text } satisfies Version); v.delete(newest(id, next - KEEP - 1))
  projects.put({ ...card, n: next, mark: newId(), changed: now })
})
export interface Removed { card: Card; versions: Version[] }
export const remove = (id: string) => use('readwrite', async (projects, v): Promise<Removed | null> => {
  const card = await done<Card | undefined>(projects.get(id)); if (!card) return null
  const all = await done<Version[]>(v.getAll(newest(id)))
  projects.delete(id); v.delete(newest(id))
  return { card, versions: all }
})
/** Undo for `remove`. If the project was saved again in the meantime, the old one comes back beside it. */
export const putBack = (r: Removed) => use('readwrite', async (projects, v) => {
  const id = await done(projects.getKey(r.card.id)) === undefined ? r.card.id : newId()
  projects.put({ ...r.card, id }); for (const x of r.versions) v.put({ ...x, id })
})
export const clear = () => use('readwrite', async (projects, v) => { projects.clear(); v.clear() })
