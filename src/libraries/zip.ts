// Reads a .zip file: the names in it, and each file when it is asked for
export interface Packed { name: string; size: number; read(): Promise<Uint8Array> }

const END = 0x06054b50, ENTRY = 0x02014b50, STORED = 0, DEFLATED = 8
/** Null: this is no .zip file, or a damaged one */
export function openZip(b: Uint8Array): Packed[] | null {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), names = new TextDecoder(); let end = b.length - 22
  while (end >= 0 && end > b.length - 66_000 && v.getUint32(end, true) !== END) end--
  if (end < 0 || v.getUint32(end, true) !== END) return null
  const out: Packed[] = []
  try {
    for (let at = v.getUint32(end + 16, true), n = v.getUint16(end + 10, true); n-- > 0;) {
      if (v.getUint32(at, true) !== ENTRY) return null
      const how = v.getUint16(at + 10, true), packed = v.getUint32(at + 20, true), size = v.getUint32(at + 24, true), long = v.getUint16(at + 28, true), start = v.getUint32(at + 42, true), name = names.decode(b.subarray(at + 46, at + 46 + long)).replaceAll('\\', '/')
      at += 46 + long + v.getUint16(at + 30, true) + v.getUint16(at + 32, true)
      if (!name.endsWith('/')) out.push({ name, size, async read() {
        const from = start + 30 + v.getUint16(start + 26, true) + v.getUint16(start + 28, true), body = b.slice(from, from + packed)
        if (how === STORED) return body
        if (how !== DEFLATED) throw new Error('packed in a way that is not known')
        return unpack(body, size)
      } })
    }
  } catch { return null }
  return out
}
/** Never more than the file says it has: a small .zip can hold something huge */
async function unpack(body: Uint8Array<ArrayBuffer>, size: number): Promise<Uint8Array> {
  const from = new Blob([body]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), out = new Uint8Array(size); let n = 0
  for (;;) { const { done, value } = await from.read(); if (done) break; if (n + value.length > size) { await from.cancel(); throw new Error('longer than it says') } out.set(value, n); n += value.length }
  return out
}
