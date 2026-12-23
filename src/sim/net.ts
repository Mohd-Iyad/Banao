// The internet for the ESP boards. The browser opens the page: only http and https, without cookies, and not in hidden checks.
import type { WebReply } from './protocol'

/** What the board can take in, in bytes */
const MOST = 12_000, PATIENCE_MS = 12_000
/** A sketch without a delay must not flood somebody else's site */
const SPACE_MS = 1000
let last = 0

const headersOf = (lines: string[]) => lines.flatMap(l => { const i = l.indexOf(':'); return i > 0 ? [[l.slice(0, i).trim(), l.slice(i + 1).trim()] as [string, string]] : [] })
/** "GET\nhttps://...\nName: value\n\nbody" */
export function readRequest(text: string): { method: string; url: string; headers: [string, string][]; body: string } {
  const cut = text.indexOf('\n\n'), [method, url, ...rest] = text.slice(0, cut < 0 ? undefined : cut).split('\n'); return { method, url: (url ?? '').trim(), headers: headersOf(rest), body: cut < 0 ? '' : text.slice(cut + 2) }
}
/** "id\n200\ntext/html\nName: value\n\nbody" */
export function readReply(text: string): WebReply & { id: number } {
  const cut = text.indexOf('\n\n'), [id, code, type, ...rest] = text.slice(0, cut < 0 ? undefined : cut).split('\n')
  return { id: +id, code: +code, type, to: headersOf(rest).find(([n]) => n.toLowerCase() === 'location')?.[1] ?? null, body: cut < 0 ? '' : text.slice(cut + 2) }
}

/** Pasted pages count without what stands after "#" */
export const plainUrl = (url: string) => { try { return new URL(url.trim()).href.replace(/#.*$/, '') } catch { return url } }

/** `shut` is the address of a page that did not open, for the person to open by hand */
export async function fetchPage(text: string, secure: boolean, still = () => true, pasted: Record<string, string> = {}): Promise<{ code: number; body: Uint8Array; shut?: string }> {
  const { method, headers, body, url } = readRequest(text), none = { code: -1, body: new Uint8Array() }
  let to: URL; try { to = new URL(url) } catch { return none }
  if (!/^https?:$/.test(to.protocol)) return none
  if (method === 'GET' && Object.hasOwn(pasted, plainUrl(url))) return { code: 200, body: new TextEncoder().encode(pasted[plainUrl(url)]).slice(0, MOST) }
  if (secure) to.protocol = 'https:' // a safe page may not open an unsafe one
  for (let wait: number; (wait = last + SPACE_MS - Date.now()) > 0;) await new Promise(r => setTimeout(r, wait))
  if (!still()) return none // stopped, or the program gave up and asks for something else
  last = Date.now()
  try {
    const r = await fetch(to, { method, headers, body: method === 'GET' ? undefined : body, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', signal: AbortSignal.timeout(PATIENCE_MS) })
    return { code: r.status, body: new Uint8Array(await r.arrayBuffer()).slice(0, MOST) }
  } catch { return method === 'GET' ? { ...none, shut: plainUrl(url) } : none }
}
