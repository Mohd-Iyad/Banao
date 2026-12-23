// A stand-in for the database, for tests and for trying things on this computer. It forgets everything when it stops.
import type { Command, Db } from './classes'

export function memory(now: () => number = Date.now): Db {
  const all = new Map<string, { v: string | Map<string, string>; ends: number }>()
  const get = (k: string) => { const x = all.get(k); if (x && x.ends <= now()) { all.delete(k); return } return x }
  const hash = (k: string) => { let x = get(k); if (!x) all.set(k, x = { v: new Map(), ends: Infinity }); return x.v as Map<string, string> }
  const run = ([name, key, ...a]: Command): unknown => {
    const k = String(key), r = a.map(String)
    switch (name) {
      case 'GET': return get(k)?.v ?? null
      case 'SET': { if (r.includes('NX') && get(k)) return null; const ex = r.indexOf('EX'); all.set(k, { v: r[0], ends: ex > 0 ? now() + +r[ex + 1] * 1000 : Infinity }); return 'OK' }
      case 'DEL': return [k, ...r].filter(x => all.delete(x)).length
      case 'INCR': { const x = get(k), n = Number(x?.v ?? 0) + 1; all.set(k, { v: String(n), ends: x?.ends ?? Infinity }); return n }
      case 'EXPIRE': { const x = get(k); if (!x || (r[1] === 'NX' && x.ends !== Infinity)) return 0; x.ends = now() + +r[0] * 1000; return 1 }
      case 'HSET': hash(k).set(r[0], r[1]); return 1
      case 'HGET': return get(k) ? hash(k).get(r[0]) ?? null : null
      case 'HLEN': return get(k) ? hash(k).size : 0
      case 'HDEL': return get(k) ? r.filter(f => hash(k).delete(f)).length : 0
      case 'HGETALL': return get(k) ? [...hash(k)].flat() : []
      default: throw new Error(`The stand-in does not know ${name}`)
    }
  }
  return async commands => commands.map(run)
}
