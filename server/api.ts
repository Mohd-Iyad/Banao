// The small server of live classes. It runs on Vercel beside the site, at /api/banao, and keeps its data in Upstash Redis.
// The address and the key of the database are settings of the Vercel project. They are never in this repository.
import { fingerprint, look, tidy, LENGTH } from '../src/organise/codes'
import { answer, type Db } from './classes'

const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {}
const URL_ = env.KV_REST_API_URL ?? env.UPSTASH_REDIS_REST_URL, KEY = env.KV_REST_API_TOKEN ?? env.UPSTASH_REDIS_REST_TOKEN
const upstash: Db = async commands => {
  const r = await fetch(`${URL_}/pipeline`, { method: 'POST', headers: { Authorization: `Bearer ${KEY}` }, body: JSON.stringify(commands), signal: AbortSignal.timeout(6000) })
  if (!r.ok) throw new Error(`The database answered ${r.status}`)
  return (await r.json() as { result?: unknown; error?: string }[]).map(x => { if (x.error) throw new Error(x.error); return x.result })
}
export const check = async (code: string) => { const c = tidy(code), print = c.length === LENGTH ? await fingerprint(c) : ''; return { print, answer: print ? look(print) : 'no' as const } }

export async function serve(request: Request, db: Db | null = URL_ && KEY ? upstash : null): Promise<Response> {
  const say = (status: number, body: unknown) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
  if (request.method === 'GET') return say(200, { ready: !!db })
  // Only pages of this same site may use it
  const origin = request.headers.get('origin'); if (request.method !== 'POST' || !origin || new URL(origin).host !== request.headers.get('host')) return say(403, { error: 'site' })
  if (!db) return say(503, { error: 'off' })
  const text = await request.text(); if (text.length > (text.includes('"do":"paper"') ? 420_000 : text.includes('"do":"sheet"') ? 240_000 : /"do":"(create|change)"/.test(text) ? 420_000 : 20_000)) return say(413, { error: 'long' })
  try {
    const from = request.headers.get('x-real-ip') ?? request.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? 'here'
    const { status, body } = await answer(JSON.parse(text), from, { db, now: Date.now, check, still: p => look(p) === 'yes' }); return say(status, body)
  } catch (e) { if (e instanceof SyntaxError) return say(400, { error: 'what' }); console.error(e instanceof Error ? e.message : e); return say(503, { error: 'busy' }) }
}
export default { fetch: (request: Request) => serve(request) }
