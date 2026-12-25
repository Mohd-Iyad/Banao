// Gets one packed file and unpacks it. The worker is closed afterwards, so what unpacking leaves in memory is free at once.
import { BrotliDecode } from 'brotli/decode.js'

/** The bytes as they travel. The page hears how many have arrived. */
async function overNetwork(url) {
  const r = await fetch(url); if (!r.ok || !r.body) throw new Error(`${url}: ${r.status}`)
  const reader = r.body.getReader(), parts = []; let size = 0
  for (let x; !(x = await reader.read()).done;) { parts.push(x.value); size += x.value.length; postMessage({ got: x.value.length }) }
  const out = new Int8Array(size); let at = 0; for (const p of parts) { out.set(p, at); at += p.length } return out
}
/** Unpacked files stay in the browser for the next visit. One that has changed takes the place of the old one. */
async function unpacked(url, keep) {
  const kept = keep && await globalThis.caches?.open('banao-esp').catch(() => null), hit = await kept?.match(url); if (hit) return hit.arrayBuffer()
  const d = BrotliDecode(await overNetwork(url)), bytes = d.buffer.byteLength === d.length ? d.buffer : d.slice().buffer
  // A full disk or a private window only means that the next visit unpacks it again
  if (kept) await kept.delete(url, { ignoreSearch: true }).then(() => kept.put(url, new Response(bytes))).catch(() => {})
  return bytes
}
onmessage = async ({ data: { url, keep, program } }) => {
  try {
    const bytes = await unpacked(url, keep)
    if (program) postMessage({ done: await WebAssembly.compile(bytes) }); else postMessage({ done: bytes }, [bytes])
  } catch (e) { postMessage({ error: String(e?.message ?? e) }) }
}
