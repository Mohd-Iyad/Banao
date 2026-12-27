// Export, open and drop. Opening a file never loses the work on the screen and never runs anything.
import { signal } from '@preact/signals'
import { say, tip } from '../app/bridge'
import { board, edit, project } from '../app/store'
import { codeOf } from '../model/code'
import { langOf } from '../python/files'
import { filesFor } from '../python/libs'
import { putLibrary } from '../libraries/add'
import { emptyProject, LIMITS } from '../model/types'
import { fromFile, toFile, TOO_BIG } from './file'
import { current, readOnly, saveNow, saveProblem, showFile, snapshot } from './store'

type Spot = Element | { x: number; y: number }
/** Says something about a button in the top bar, or at a point */
export const tell: typeof say = (text, at, action) => {
  const r = at instanceof Element ? at.getBoundingClientRect() : null, stage = r && document.querySelector('.stage')?.getBoundingClientRect()
  // Over the circuit, because under its button it would cover Run and Restart
  say(text, stage?.width ? { x: stage.left + stage.width / 2, y: stage.top + 52 } : r ? { x: r.left + r.width / 2, y: r.bottom + 2 } : at, action)
  // It goes by itself. With a question it stays.
  const mine = tip.peek(); if (!action) setTimeout(() => { if (tip.peek() === mine) tip.value = null }, 5000)
}

/** A file name that Windows, Mac and Linux all accept */
export function fileName(title: string): string {
  const name = title.replace(/[\u0000-\u001F\u007F<>:"/\\|?*]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60).replace(/^[. ]+|[. ]+$/g, '')
  return !name || /^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i.test(name) ? 'Banao project' : name
}
/** The Arduino program only takes plain letters, numbers and _ */
export const sketchName = (title: string) => title.normalize('NFKD').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60) || 'banao_sketch'

function download(name: string, data: string | Uint8Array<ArrayBuffer>, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type })), a = Object.assign(document.createElement('a'), { href: url, download: name })
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** Puts a file of the project in the downloads, without changing anything. Returns its name. Throws if the file could not be opened again. */
export function saveCopy(): string {
  const text = readOnly.value ?? toFile(snapshot()), check = fromFile(text); if (!check.ok) throw new Error(check.why)
  const name = `${fileName(project.value.meta.title)}.banao`; download(name, text, 'application/json'); return name
}

export type Kind = 'banao' | 'pdf' | 'docx' | 'ino'
export const exportName = (title: string, kind: Kind) => `${kind === 'ino' ? sketchName(title) : fileName(title)}.${kind === 'ino' && langOf(project.value, board.value) === 'python' ? 'py' : kind}`
/** Saves the project as a file with this name, and says so. The name becomes the title too, unless the file cannot be changed or no name was typed.
 *  Throws if a PDF or Word file could not be made. `stopped` is asked just before saving: true if people closed the window meanwhile. */
export async function exportAs(kind: Kind, typed: string, at: Spot, done: () => void, stopped = () => false): Promise<void> {
  const title = typed.trim(), name = exportName(title, kind)
  if (title && title !== project.value.meta.title && readOnly.value === null) edit(p => ({ ...p, meta: { ...p.meta, title } }))
  if (kind === 'banao') {
    const text = readOnly.value ?? toFile(snapshot()), check = fromFile(text)
    download(name, text, 'application/json'); done()
    return tell(check.ok ? `Saved as ${name} in your downloads.` : `Saved as ${name}, but Banao cannot open it again yet. ${check.why}`, at)
  }
  if (kind === 'ino') { done(); return exportSketch(at, name) }
  const now = project.value, { makePaper } = await import('./paper')
  const { bytes, drawn } = await makePaper(title ? { ...now, meta: { ...now.meta, title } } : now, kind)
  if (stopped()) return
  download(name, bytes, kind === 'pdf' ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'); done()
  tell(`Saved as ${name} in your downloads.${drawn ? '' : ' The picture of the circuit could not be drawn, so it is not in the file.'}`, at)
}
/** The code of the board on screen, or of this one. For Python the libraries that MicroPython does not have come along. */
export function exportSketch(at: Spot, name?: string, id = board.value) {
  const title = project.value.meta.title, py = langOf(project.value, id) === 'python'; name ??= `${sketchName(title)}.${py ? 'py' : 'ino'}`
  if (py) {
    const code = codeOf(project.value, id), main = name; download(main, code, 'text/plain')
    return void filesFor(code).then(files => { for (const f of files) download(f.name, f.text, 'text/plain'); tell(`Saved your code as ${main}${files.length ? `, and beside it ${files.map(f => f.name).join(' and ')},` : ''} in your downloads.`, at) }, () => tell(`Saved your code as ${main} in your downloads.`, at))
  }
  download(name, codeOf(project.value, id), 'text/plain'); tell(`Saved your code as ${name} in your downloads.`, at)
}

/** What to tell people about the file that is open now: what was left out, unknown parts, a newer version. Empty when there is nothing to say. */
export const fileNotes = signal<string[]>([])

/** An empty table. The work on the screen stays in My projects. */
export async function newProject(at: Spot, evenIfNotSaved = false): Promise<void> {
  if (!await saveNow() && !evenIfNotSaved) return tell(`Your work on the screen is not saved. ${saveProblem.value}`, at, { label: 'Start a new one anyway', do: () => void newProject(at, true) })
  const kept = current.value !== null; showFile(emptyProject()); fileNotes.value = []
  tell(kept ? 'New project. Your last one is in My projects.' : 'New project.', at)
}

export async function openText(text: string, at: Spot, evenIfNotSaved = false): Promise<boolean> {
  const r = fromFile(text)
  if (!r.ok) { tell(r.why, at); return false }
  if (!await saveNow() && !evenIfNotSaved) {
    tell(`Your work on the screen is not saved, so the file was not opened. ${saveProblem.value}`, at, { label: 'Open it anyway', do: () => void openText(text, at, true) }); return false
  }
  showFile(r.project, r.newer ? text : undefined)
  const n = r.unknownParts.length
  fileNotes.value = [...(n ? [`This Banao does not know ${n === 1 ? 'one kind of part' : `${n} kinds of parts`} in this file: ${r.unknownParts.join(', ')}. ${n === 1 ? 'It is' : 'They are'} kept, but will not work.`] : []), ...r.notes]
  tell(`Opened ${r.project.meta.title || 'the project'}. Press Run when you are ready.`, at)
  return true
}
async function openBlob(file: File, at: Spot) {
  if (/\.zip$/i.test(file.name) && document.querySelector('.stage')) return tell((await putLibrary(file)).say, at)
  if (file.size > LIMITS.bytes) return tell(TOO_BIG, at)
  if (/\.(ino|cpp|c|h)$/i.test(file.name)) return tell('This is only code, not a whole project. Open it with a text program, then copy the code into the code box.', at)
  let text: string
  try { text = await file.text() } catch { return tell('This file could not be read. Copy it to this computer and try again.', at) }
  await openText(text, at)
}
export function openFile(at: Spot) {
  const pick = Object.assign(document.createElement('input'), { type: 'file', accept: '.banao,.json' })
  pick.onchange = () => { const f = pick.files?.[0]; if (f) void openBlob(f, at) }
  pick.click()
}

/** True while a file is held over the page */
export const dropping = signal(false)
let watching = false
/** A file can be dropped anywhere. Dragging parts inside Banao is not touched. */
export function watchDrops() {
  if (watching) return
  watching = true
  const hasFile = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files')
  window.addEventListener('dragover', e => { if (!hasFile(e)) return; e.preventDefault(); e.dataTransfer!.dropEffect = 'copy'; dropping.value = true })
  window.addEventListener('dragleave', e => { if (!e.relatedTarget) dropping.value = false })
  window.addEventListener('drop', e => {
    if (!hasFile(e)) return
    e.preventDefault(); dropping.value = false
    const at = { x: e.clientX, y: e.clientY }, files = e.dataTransfer!.files
    if (files.length > 1) tell('Drop one file at a time.', at); else if (files[0]) void openBlob(files[0], at)
  })
}
