// Puts the library of a .zip file into the project that is open
import { edit, project, readOnly } from '../app/store'
import { addLibrary, fromZip, MOST_ALL, toCode } from './library'

const BIGGEST = 30_000_000
export async function putLibrary(file: File): Promise<{ ok: boolean; say: string }> {
  const no = (say: string) => ({ ok: false, say })
  if (readOnly.value !== null) return no('This project cannot be changed.')
  if (file.size > BIGGEST) return no('This file is too large for Banao.')
  let bytes: Uint8Array
  try { bytes = new Uint8Array(await file.arrayBuffer()) } catch { return no('This file could not be read. Copy it to this computer and try again.') }
  const r = await fromZip(bytes); if (!r.ok) return no(r.why)
  const { library } = r, f = await toCode(library), code = project.value.code.slice(1), others = code.filter(x => x.name !== f.name)
  if (others.length > 17) return no('This project has too many libraries. Take one out first.')
  if ([...others, f].reduce((n, x) => n + x.text.length, 0) > MOST_ALL) return no('There is no room for this library in the project. Take another one out first.')
  edit(p => addLibrary(p, f))
  return { ok: true, say: `${library.name} is ${others.length < code.length ? 'replaced by this one' : 'in your project'}. Write #include <${(JSON.parse(f.text) as { header: string }).header}> at the top of your code.` }
}
