// Takes the pictures out of a ZIP file, in the browser itself. Nothing else of the file is read or kept.
export interface Found { name: string; read: () => Promise<Blob> }
const TYPES: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' }
export const kindOf = (name: string) => TYPES[name.split('.').pop()!.toLowerCase()] ?? ''
const MOST_FILES = 2000, MOST_BYTES = 40_000_000

/** Every file inside, without folders and without what a Mac adds. Throws if it is not a ZIP file that can be read. */
export async function openZip(file: Blob): Promise<Found[]> {
  const from = Math.max(0, file.size - 65_557), tail = new DataView(await file.slice(from).arrayBuffer())
  let end = tail.byteLength - 22; while (end >= 0 && tail.getUint32(end, true) !== 0x06054b50) end--
  if (end < 0) throw new Error('zip')
  const count = tail.getUint16(end + 10, true), size = tail.getUint32(end + 12, true), start = tail.getUint32(end + 16, true)
  if (count > MOST_FILES || start + size > file.size) throw new Error('zip')
  const list = new DataView(await file.slice(start, start + size).arrayBuffer()), out: Found[] = []
  for (let i = 0, at = 0; i < count; i++) {
    if (at + 46 > list.byteLength || list.getUint32(at, true) !== 0x02014b50) throw new Error('zip')
    const flags = list.getUint16(at + 8, true), method = list.getUint16(at + 10, true), packed = list.getUint32(at + 20, true), whole = list.getUint32(at + 24, true), long = list.getUint16(at + 28, true), more = list.getUint16(at + 30, true) + list.getUint16(at + 32, true), head = list.getUint32(at + 42, true)
    const bytes = new Uint8Array(list.buffer, at + 46, long); at += 46 + long + more
    let name: string; try { name = new TextDecoder('utf-8', { fatal: true }).decode(bytes) } catch { name = new TextDecoder('windows-1252').decode(bytes) }
    if (/[\\/]$/.test(name) || /(^|[\\/])(__MACOSX[\\/]|\.)/.test(name)) continue
    out.push({ name, read: async () => {
      if (flags & 1 || (method !== 0 && method !== 8) || whole > MOST_BYTES) throw new Error('zip')
      const h = new DataView(await file.slice(head, head + 30).arrayBuffer()), first = head + 30 + h.getUint16(26, true) + h.getUint16(28, true), body = file.slice(first, first + packed)
      if (method === 0) return new Blob([body], { type: kindOf(name) })
      const r = body.stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), parts: BlobPart[] = []; let n = 0
      for (;;) { const { done, value } = await r.read(); if (done) break; n += value.length; if (n > MOST_BYTES) { await r.cancel(); throw new Error('zip') } parts.push(value) }
      return new Blob(parts, { type: kindOf(name) })
    } })
  }
  return out
}
