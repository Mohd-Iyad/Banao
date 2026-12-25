// The phone beside an ESP32. For Bluetooth LE it speaks the language of real apps (GATT): it asks the board what it offers, reads, writes and listens.
// For the older Bluetooth serial it is a page of text. The chip hands both over: tools/esp32-chip/src/lib.rs.

export type Can = 'read' | 'write' | 'listen'
export interface Thing { handle: number; uuid: string; can: Can[]; value: number[] | null; /** How often a value came by itself */ came: number; listening: boolean }
export interface Service { uuid: string; things: Thing[] }
export interface PhoneView {
  /** Bluetooth LE. Null: the program does not use it. `seen`: phones can find the board now. */
  ble: { name: string; seen: boolean; link: 'off' | 'joining' | 'on'; services: Service[]; why: string } | null
  /** Bluetooth serial. Null: the program has not begun it. */
  serial: { name: string; on: boolean; text: string } | null
}
export type PhoneDo = { do: 'join' | 'leave' | 'serial-join' | 'serial-leave' } | { do: 'read'; handle: number } | { do: 'write'; handle: number; value: number[] } | { do: 'listen'; handle: number; on: boolean } | { do: 'serial-say'; text: string }

const MOST_TEXT = 6000, MTU = 247, OK_ERROR = 0x0a, LAST = 0xffff
const hex = (b: number[]) => b.map(x => x.toString(16).padStart(2, '0')).join(''), low = (n: number) => [n & 255, n >> 8], word = (b: number[], i: number) => b[i] | b[i + 1] << 8
const uuidOf = (b: number[]) => { const s = hex([...b].reverse()); return s.length === 32 ? s.replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-') : s }
/** What the board answers when it does not want to */
const WHY: Record<number, string> = { 2: 'The board does not let anybody read this.', 3: 'The board does not let anybody write this.', 5: 'This needs pairing, and this phone cannot pair.', 8: 'This needs pairing, and this phone cannot pair.', 13: 'The board wants a value of another length.', 15: 'This needs pairing, and this phone cannot pair.' }
interface Ask { pdu: number[]; then(answer: number[] | null, error: number): void }
interface Found extends Thing { end: number; ccc: number; quick: boolean; /** The board wants to hear that the value has arrived */ sure: boolean }

export function createPhone() {
  let view: PhoneView = { ble: null, serial: null }, asks: Ask[] = [], busy: Ask | null = null, mtu = 23, found: Found[] = [], changed = false, text = new TextDecoder()
  /** Orders for the chip. It may not be asked while it runs, so they wait here. */
  const out: string[] = []
  const show = () => { changed = true }, ble = (b: Partial<NonNullable<PhoneView['ble']>>) => { view = { ...view, ble: { name: '', seen: false, link: 'off', services: [], why: '', ...view.ble, ...b } }; show() }
  const send = (pdu: number[]) => { out.push(`att ${hex(pdu)}`) }, next = () => { if (!busy && (busy = asks.shift() ?? null)) send(busy.pdu) }
  const ask = (pdu: number[], then: Ask['then']) => { asks.push({ pdu, then }); next() }
  const paint = () => { const { services } = view.ble!; ble({ services: services.map(s => ({ ...s, things: s.things.map(t => { const { handle, uuid, can, value, came, listening } = found.find(f => f.handle === t.handle)!; return { handle, uuid, can, value, came, listening } }) })) }) }

  function discover() {
    const services: { uuid: string; from: number; to: number }[] = []
    ask([0x02, ...low(MTU)], a => { mtu = a ? Math.max(23, Math.min(MTU, word(a, 1))) : 23 })
    const group = (from: number) => ask([0x10, ...low(from), 0xff, 0xff, 0x00, 0x28], a => {
      if (a) { for (let i = 2; i + a[1] <= a.length; i += a[1]) services.push({ from: word(a, i), to: word(a, i + 2), uuid: uuidOf(a.slice(i + 4, i + a[1])) }); const to = services.at(-1)!.to; if (to < LAST && to >= from) return group(to + 1) }
      things(0)
    })
    const things = (n: number) => {
      const s = services[n]; if (!s) return switches()
      const mine: Found[] = [], from = (at: number) => ask([0x08, ...low(at), ...low(s.to), 0x03, 0x28], a => {
        if (a) for (let i = 2; i + a[1] <= a.length; i += a[1]) {
          const does = a[i + 2], handle = word(a, i + 3), can: Can[] = [...does & 2 ? ['read' as const] : [], ...does & 12 ? ['write' as const] : [], ...does & 48 ? ['listen' as const] : []]
          if (mine.length) mine.at(-1)!.end = word(a, i) - 1; mine.push({ handle, uuid: uuidOf(a.slice(i + 5, i + a[1])), can, value: null, came: 0, listening: false, end: s.to, ccc: 0, quick: !(does & 8), sure: !(does & 16) })
        }
        const last = mine.at(-1)?.handle ?? s.to; if (a && last < s.to && last >= at) return from(last + 1)
        found.push(...mine); things(n + 1)
      }); from(s.from)
    }
    /** Where to say that values may come by themselves (0x2902) */
    const switches = () => {
      const todo = found.filter(f => f.can.includes('listen') && f.end > f.handle), one = (i: number) => {
        const f = todo[i]; if (!f) { ble({ link: 'on', services: services.filter(s => !/^180[01]$/.test(s.uuid)).map(s => ({ uuid: s.uuid, things: found.filter(x => x.handle > s.from && x.handle <= s.to) })) }); return paint() }
        ask([0x04, ...low(f.handle + 1), ...low(f.end)], a => { if (a) { const n = a[1] === 1 ? 4 : 18; for (let k = 2; k + n <= a.length; k += n) if (n === 4 && word(a, k + 2) === 0x2902) f.ccc = word(a, k) } one(i + 1) })
      }; one(0)
    }
    group(1)
  }
  function heard(b: number[]) {
    const op = b[0]
    if (op === 0x1b || op === 0x1d) { if (op === 0x1d) send([0x1e]); const f = found.find(f => f.handle === word(b, 1)); if (f) { f.value = b.slice(3); f.came++; paint() } return }
    // The board may ask too. This phone offers nothing.
    if (op === 0x02) return send([0x03, ...low(MTU)])
    if (op !== 0x01 && !(op & 1)) { if (op < 0x40 && op !== 0x1e) send([0x01, op, b[1] ?? 0, b[2] ?? 0, 0x06]); return }
    const was = busy; busy = null; if (was) { if (op === 0x01) was.then(null, b[4]); else was.then(b, 0) } next()
  }
  const gone = () => { asks = []; busy = null; found = []; mtu = 23 }
  const refused = (error: number) => ble({ why: WHY[error] ?? `The board said no (error ${error}).` })

  return {
    out, get view() { return view },
    /** Has anything changed since the last time? */
    fresh() { const was = changed; changed = false; return was },
    /** The board starts again */
    reset() { if (!view.ble && !view.serial) return; gone(); out.length = 0; view = { ble: null, serial: null }; show() },
    /** A line from the chip: "t=1.5s advertising name="Lamp" ..." */
    hear(line: string) {
      const what = line.replace(/^t=\S+ /, ''), att = /^att-rx ([0-9a-f]+)$/.exec(what)
      if (att) return heard(att[1].match(/../g)!.map(x => parseInt(x, 16)))
      if (what.startsWith('advertising stopped')) { if (view.ble) ble({ seen: false }) }
      else if (what.startsWith('advertising ')) { const name = /name=("(?:[^"\\]|\\.)*")/.exec(what)?.[1]; let is = ''; try { is = name ? JSON.parse(name.replace(/\\u\{(\w+)\}/g, (_, x: string) => `\\u${x.padStart(4, '0')}`)) as string : '' } catch { /* an odd name */ } ble({ seen: true, name: is }) }
      else if (what.startsWith('connected ')) { if (what.endsWith('guest=peripheral')) { gone(); ble({ link: 'joining', seen: false, services: [], why: '' }); discover() } }
      else if (what === 'disconnected') { gone(); if (view.ble) ble({ link: 'off', services: [] }) }
    },
    /** What the sketch does with Bluetooth serial. 0: text, 1: it begins, 2: it sends the phone away, 3: it ends */
    serial(kind: number, b: Uint8Array) {
      const s = view.serial
      if (kind === 1) { text = new TextDecoder(); view = { ...view, serial: { name: new TextDecoder().decode(b), on: false, text: '' } } }
      else if (kind === 3) view = { ...view, serial: null }
      else if (s) view = { ...view, serial: kind === 2 ? { ...s, on: false } : { ...s, text: (s.text + text.decode(b, { stream: true })).slice(-MOST_TEXT) } }
      show()
    },
    /** What a person does on the phone. Gives what the chip has to hear for Bluetooth serial: [0 text, 1 comes, 2 leaves] */
    act(c: PhoneDo): [number, Uint8Array] | null {
      const none = new Uint8Array(), f = 'handle' in c ? found.find(f => f.handle === c.handle) : undefined
      if (c.do === 'serial-join' || c.do === 'serial-leave') { if (!view.serial) return null; const on = c.do === 'serial-join'; view = { ...view, serial: { ...view.serial, on } }; show(); return [on ? 1 : 2, none] }
      if (c.do === 'serial-say') return view.serial?.on ? [0, new TextEncoder().encode(c.text)] : null
      if (!view.ble) return null
      if (c.do === 'join') { if (view.ble.link === 'off' && view.ble.seen) { ble({ link: 'joining', why: '' }); out.push('connect') } }
      else if (c.do === 'leave') { if (view.ble.link !== 'off') out.push('disconnect') }
      else if (!f || view.ble.link !== 'on') return null
      else if (c.do === 'read') {
        const all: number[] = [], more = (a: number[] | null, e: number) => { if (!a) { if (!all.length || e !== OK_ERROR && e !== 7) return refused(e) } else { all.push(...a.slice(1)); if (a.length === mtu) return ask([0x0c, ...low(f.handle), ...low(all.length)], more) } f.value = all; ble({ why: '' }); paint() }
        ask([0x0a, ...low(f.handle)], more)
      } else if (c.do === 'write') {
        if (c.value.length > mtu - 3) ble({ why: `That is too long. ${mtu - 3} letters fit in one message.` })
        else if (f.quick) { send([0x52, ...low(f.handle), ...c.value]); ble({ why: '' }) } else ask([0x12, ...low(f.handle), ...c.value], (a, e) => a ? ble({ why: '' }) : refused(e))
      } else if (c.do !== 'listen') return null
      else if (f.ccc) ask([0x12, ...low(f.ccc), c.on ? f.sure ? 2 : 1 : 0, 0], (a, e) => { if (!a) return refused(e); f.listening = c.on; ble({ why: '' }); paint() })
      else ble({ why: 'The code has no BLE2902 for this one, so a phone cannot switch it on.' })
      return null
    },
  }
}
export type Phone = ReturnType<typeof createPhone>
