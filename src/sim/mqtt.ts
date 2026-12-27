// A practice message server (MQTT) for the ESP boards. It lives inside the simulation, so it works without internet and nobody else can read along.

/** What happens to messages, for the page: the board joins, leaves, listens to a topic, stops listening, or sends */
export interface Talk { do: 'join' | 'leave' | 'listen' | 'quiet' | 'send'; topic: string; text: string }

/** "+" stands for one step of a topic, "#" for all the rest */
export function fits(filter: string, topic: string): boolean {
  const f = filter.split('/'), t = topic.split('/')
  for (let i = 0; i < f.length; i++) { if (f[i] === '#') return true; if (i >= t.length || f[i] !== '+' && f[i] !== t[i]) return false }
  return f.length === t.length
}
/** For the board: the length of the topic, the topic, the length of the text, the text */
export function pack(topic: string, text: string): Uint8Array {
  const part = (s: string) => { const b = new TextEncoder().encode(s).slice(0, 8000); return [b.length & 255, b.length >> 8, ...b] }
  return Uint8Array.from([...part(topic), ...part(text)])
}

/** The boards of a circuit, and what each server keeps for later */
export interface Post { boards: MessageServer[]; kept: Map<string, Map<string, string>> }
/** The server as one board sees it. Boards that name the same server hear each other. */
export class MessageServer {
  private wanted = new Set<string>(); private at = ''
  constructor(private toBoard: (b: Uint8Array) => void, private tell: (t: Talk) => void, private post: Post = { boards: [], kept: new Map() }) { post.boards.push(this) }
  private get kept() { let k = this.post.kept.get(this.at); if (!k) this.post.kept.set(this.at, k = new Map()); return k }
  /** From the board: C server | D | S topic | U topic | P keep topic text, with a line for each */
  hear(all: string) {
    const [what, a = '', b = '', ...rest] = all.split('\n')
    if (what === 'C') { this.wanted.clear(); this.at = a; this.tell({ do: 'join', topic: '', text: a }) }
    else if (what === 'D') { this.wanted.clear(); this.tell({ do: 'leave', topic: '', text: '' }) }
    else if (what === 'S') { this.wanted.add(a); this.tell({ do: 'listen', topic: a, text: '' }); for (const [t, x] of this.kept) if (fits(a, t)) this.toBoard(pack(t, x)) }
    else if (what === 'U') { this.wanted.delete(a); this.tell({ do: 'quiet', topic: a, text: '' }) }
    else if (what === 'P') { const text = rest.join('\n'); this.tell({ do: 'send', topic: b, text }); if (a === '1') { if (text) this.kept.set(b, text); else this.kept.delete(b) } for (const x of this.post.boards) if (x.at === this.at) x.send(b, text) }
  }
  /** A message for this board, if it listens. A board also hears its own, as on a real server. */
  send(topic: string, text: string) {
    if ([...this.wanted].some(f => fits(f, topic))) this.toBoard(pack(topic, text))
  }
}
