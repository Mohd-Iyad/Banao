// Everything a person needs to build the circuit on a real table, worked out from the project itself
import { buildNets } from '../model/nets'
import { type Part, type Project, type Ref, splitRef } from '../model/types'
import { PARTS } from '../parts'
import { bandsOf, ohmsText } from '../parts/resistor-code'
import { cap, end, short, start, the } from './say'

export interface Need { count: number; name: string; detail?: string; /** Not in a usual starter kit */ rare?: boolean }
export interface Placed { id: string; name: string; legs: [leg: string, place: string][]; how: string }
/** `n` is also written on this wire in the drawing */
export interface Joint { n: number; id: string; from: Ref; to: Ref; text: string }
export interface RealBuild {
  title: string; needs: Need[]; places: Placed[]
  joints: { title: string; note: string; list: Joint[] }[]
  warnings: string[]; code: string | null; upload: string[]; trouble: [see: string, check: string][]
}

/** These come with wires of their own */
const OWN = new Set(['battery9v', 'motor', 'supply'])
const type = (p: Project, r: Ref) => p.parts.find(x => x.id === splitRef(r)[0])?.type ?? ''
const prop = (x: Part, id: string) => x.props?.[id] ?? PARTS[x.type]?.props.find(d => d.id === id)?.default
const uF = (v: number) => v >= 1 ? `${v} µF` : v >= 0.001 ? `${+(v * 1000).toPrecision(3)} nF` : `${+(v * 1e6).toPrecision(3)} pF`
const model = (x: Part, good: string, other: string) => prop(x, 'model') === 'logic' ? `logic level${good}` : `standard${other}`

function need(x: Part): Omit<Need, 'count'>[] {
  switch (x.type) {
    case 'uno': return [{ name: 'Uno board', detail: 'An Arduino Uno, or a board that works like it' }, { name: 'USB cable that fits the board' }]
    case 'breadboard': return [{ name: 'Breadboard', detail: 'Half size, 400 holes' }]
    case 'led': return [{ name: `LED, ${prop(x, 'color')}` }]
    case 'rgbled': return [{ name: 'RGB LED, 4 legs', detail: prop(x, 'common') === 'anode' ? 'The kind with a shared + (common anode)' : 'The kind with a shared - (common cathode)' }]
    case 'resistor': { const o = +prop(x, 'ohms')!; return [{ name: `Resistor, ${ohmsText(o)}`, detail: `Stripes: ${bandsOf(o).join(', ')}` }] }
    case 'capacitor': return [{ name: `Small capacitor, ${uF(+prop(x, 'uF')!)}` }]
    case 'ecap': return [{ name: `Capacitor with + and -, ${uF(+prop(x, 'uF')!)}`, detail: 'For 16 V or more' }]
    case 'inductor': return [{ name: `Coil (inductor), ${prop(x, 'mH')} mH`, rare: true }]
    case 'diode': return [{ name: 'Diode, 1N4007' }]
    case 'button': return [{ name: 'Push button, 4 legs' }]
    case 'potentiometer': return [{ name: `Knob (potentiometer), ${ohmsText(+prop(x, 'ohms')!)}` }]
    case 'ldr': return [{ name: 'Light sensor module, 4 pins', detail: 'Not the bare sensor with 2 legs', rare: true }]
    case 'ir': return [{ name: 'Infrared sensor module, 3 pins', rare: true }]
    case 'hcsr04': return [{ name: 'Distance sensor, HC-SR04' }]
    case 'dht11': return [{ name: 'Temperature sensor, DHT11', detail: 'The kind on a small board, 3 pins' }]
    case 'buzzer': return [{ name: 'Buzzer, passive', detail: 'An active buzzer plays only one sound' }]
    case 'servo': return [{ name: 'Small servo, such as SG90' }]
    case 'motor': return [{ name: 'Small DC motor', detail: 'With wires on it' }]
    case 'battery9v': return [{ name: '9 V battery' }, { name: 'Battery clip with wires' }]
    case 'supply': return [{ name: 'Power supply with a voltage knob', rare: true }]
    case 'npn': return [{ name: 'NPN transistor, such as 2N2222' }]
    case 'pnp': return [{ name: 'PNP transistor, such as 2N2907' }]
    case 'nmos': return [{ name: 'N-type MOSFET', detail: cap(model(x, ', such as IRLZ44N', ', such as IRFZ44N')), rare: true }]
    case 'pmos': return [{ name: 'P-type MOSFET', detail: cap(model(x, '', ', such as IRF9540N')), rare: true }]
    case 'opamp': return [{ name: 'Op-amp chip, such as LM358', rare: true }]
    case 'relay': return [{ name: 'Relay module, 5 V', rare: true }]
    default: return [{ name: x.type.slice(0, 40), detail: 'This Banao does not know this part' }]
  }
}
/** A battery, a motor and a supply bring the first wire on each of their pins themselves */
function ownWires(p: Project): Set<string> {
  const pins = new Set<Ref>(), out = new Set<string>()
  for (const w of p.wires) { const r = [w.from, w.to].find(r => OWN.has(type(p, r)) && !pins.has(r)); if (r) { pins.add(r); out.add(w.id) } }
  return out
}
function needs(p: Project): Need[] {
  const out: Need[] = [], add = (n: Omit<Need, 'count'>, count = 1) => { const old = out.find(o => o.name === n.name && o.detail === n.detail); if (old) old.count += count; else if (count) out.push({ count, ...n }) }
  const order = ['uno', 'breadboard'], rank = (x: Part) => { const i = order.indexOf(x.type); return i < 0 ? order.length : i }
  for (const x of [...p.parts].sort((a, b) => rank(a) - rank(b) || a.type.localeCompare(b.type))) need(x).forEach(n => add(n))
  const own = ownWires(p); let plain = 0, socket = 0
  for (const w of p.wires) {
    if (own.has(w.id)) continue
    if ([w.from, w.to].some(r => type(p, r) === 'relay' && ['VCC', 'GND', 'IN'].includes(splitRef(r)[1]))) socket++; else plain++
  }
  add({ name: 'Jumper wire, pin to pin' }, plain); add({ name: 'Jumper wire, pin to socket' }, socket)
  return out
}

function how(x: Part, p: Project): string {
  const at = (pin: string) => x.leads?.[pin] ? splitRef(x.leads[pin])[1] : ''
  switch (x.type) {
    case 'led': return 'The long leg is +. The rim is flat beside the short leg.'
    case 'rgbled': return 'The longest leg is the shared one. The red leg is alone on one side of it.'
    case 'resistor': case 'capacitor': case 'inductor': return 'Either way round is fine.'
    case 'diode': return `The end with the stripe goes in ${at('K') || 'the - side'}.`
    case 'ecap': return 'The stripe on its side marks the short - leg.'
    case 'button': return 'Push it in across the middle gap. If it does not fit, turn it a quarter.'
    case 'potentiometer': return 'The middle leg is the signal.'
    case 'ldr': case 'ir': case 'hcsr04': case 'dht11': return 'Read the names printed beside the pins. On your sensor they can be in another order.'
    case 'buzzer': return 'The + is marked on top. It is the longer leg.'
    case 'npn': case 'pnp': return 'The order of the legs is not the same for every kind. Look at the drawing on the packet.'
    case 'nmos': case 'pmos': return 'Hold it with the writing towards you. From left to right the legs are G, D, S.'
    case 'opamp': return `It goes across the middle gap. The dot marks the leg in ${at('1OUT') || 'the first hole'}.`
    case 'servo': return 'Its brown or black wire is GND, red is power, orange or yellow is the signal.'
    case 'relay': return 'It stays on the table. Read the names printed on it: they can be in another order.'
    case 'motor': return 'It stays on the table. If it spins the wrong way, swap its two wires.'
    case 'battery9v': return 'It stays on the table. Clip it on last.'
    case 'supply': return 'It stays on the table, switched off.'
    case 'uno': return 'Put it down with the USB socket on the left, as in the drawing.'
    case 'breadboard': return `Hole a1 ${p.parts.some(y => y.type === 'uno') ? 'is on the left, on the side away from the board' : 'is on the left, at the bottom'}. The + line is red, the - line is blue or black.`
    default: return ''
  }
}
function places(p: Project): Placed[] {
  const rank = (x: Part) => x.type === 'uno' ? 0 : x.type === 'breadboard' ? 1 : x.leads ? 2 : 3
  return [...p.parts].sort((a, b) => rank(a) - rank(b)).map(x => ({
    id: x.id, name: cap(short(p, x.id)), how: how(x, p),
    legs: (PARTS[x.type]?.pins ?? []).flatMap((q): [string, string][] => x.leads?.[q.id] ? [[q.name, end(p, x.leads[q.id]).replace(/ on the breadboard$/, '')]] : []),
  }))
}

const plus = (p: Project, r: Ref) => { const [, pin] = splitRef(r), t = type(p, r); return t === 'uno' ? ['5V', '3V3', 'VIN', 'IOREF'].includes(pin) : (t === 'battery9v' || t === 'supply') && pin === '+' }
const minus = (p: Project, r: Ref) => { const [, pin] = splitRef(r), t = type(p, r); return t === 'uno' ? pin.startsWith('GND') : (t === 'battery9v' || t === 'supply') && pin === '-' }

function joints(p: Project): RealBuild['joints'] {
  const own = ownWires(p), nets = buildNets(p, PARTS), kind = p.wires.map(w => {
    const g = nets.groups[nets.of(w.from)] ?? []
    if ([w.from, w.to].some(r => ['battery9v', 'supply'].includes(type(p, r)) && splitRef(r)[1] === '+')) return 3
    return g.some(r => minus(p, r)) ? 0 : g.some(r => plus(p, r)) ? 1 : 2
  })
  const supply = p.parts.some(x => x.type === 'battery9v') ? 'battery' : 'power supply', first = (r: Ref) => type(p, r) === 'uno' ? 0 : /^[tb][pn]/.test(splitRef(r)[1]) ? 1 : 2; let n = 0
  const words: [string, string][] = [
    ['Ground wires', 'These are the way back for the electricity.'], ['Power wires', 'These bring the + to the parts.'], ['The other wires', 'These carry the signals.'], [`Last: the ${supply}`, 'Check everything above once more before you add this.'],
  ]
  return words.map(([title, note], k) => ({ title, note, list: p.wires.filter((_, i) => kind[i] === k).map(w => ({ w, a: first(w.from) <= first(w.to) ? w.from : w.to })).sort((x, y) => first(x.a) - first(y.a)).map(({ w, a }): Joint => {
    const b = a === w.from ? w.to : w.from; return { n: ++n, id: w.id, from: a, to: b, text: `${start(p, a)} to ${end(p, b)}, ${own.has(w.id) ? 'its own' : w.color} wire` }
  }) })).filter(g => g.list.length)
}

function warnings(p: Project): string[] {
  const has = (...t: string[]) => p.parts.some(x => t.includes(x.type)), nets = buildNets(p, PARTS), out: string[] = [], legs = (x: Part) => PARTS[x.type].pins.map(q => nets.groups[nets.of(`${x.id}:${q.id}`)])
  const uno = has('uno'), battery = p.parts.find(x => x.type === 'battery9v' || x.type === 'supply')
  out.push(`Unplug the ${uno ? 'USB cable' : 'battery'}${uno && battery ? ` and the ${short(p, battery.id)}` : ''} before you move a wire or a part.`)
  const pinned = p.parts.find(x => x.type === 'motor' && legs(x).some(g => g.some(r => type(p, r) === 'uno' && /^A?\d+$/.test(splitRef(r)[1]))))
  if (pinned) out.push('Do not build this as it is. The motor is wired straight to a pin of the board, and that can damage the board. It needs a MOSFET or a relay.')
  else if (has('motor') && uno) { const sw = p.parts.find(x => ['nmos', 'pmos', 'npn', 'pnp', 'relay'].includes(x.type)); out.push(`Never connect a motor straight to a pin. It needs more electricity than a pin can give.${sw ? ` Here ${the(p, sw.id)} switches it.` : ''}`) }
  if (has('diode') && has('motor')) out.push('Do not leave out the diode beside the motor. It catches the voltage spike when the motor stops.')
  if (has('led', 'rgbled')) out.push(`Never leave out the resistor of an LED.${uno ? ' It keeps the LED and the pin safe.' : ''}`)
  if (uno) out.push('One pin should give 20 mA at most, and all pins together 200 mA. That is enough for a few LEDs, not for motors or lamps.')
  if (battery) {
    const minusNet = nets.of(`${battery.id}:-`), joined = uno && nets.groups[minusNet].some(r => type(p, r) === 'uno'), b = the(p, battery.id)
    if (uno) out.push(joined ? `GND on the board and the - of ${b} are joined on purpose. Without that, the signal does not work.` : `The circuit of ${b} stays apart from the board. Do not join the two.`)
    if (battery.type === 'battery9v') out.push(`${uno ? 'The + of the battery never goes to 5V, 3.3V or a number pin. It is too strong for them. ' : ''}Do not let the two battery wires touch each other: they get very hot.`)
    else out.push('Set the voltage and a low amp limit first. Then connect the wires.')
  }
  if (has('relay')) out.push('Use the relay only with batteries. Never connect it to the electricity from the wall. That can kill.')
  if (has('servo')) out.push('A servo that has to push hard needs more than USB can give. If the board restarts, give the servo its own 5 V supply and join the two GNDs.')
  if (has('ecap')) out.push('A capacitor with + and - can burst if it is the wrong way round. Check its stripe.')
  if (p.wires.some(w => [w.from, w.to].some(r => type(p, r) === 'uno' && ['0', '1'].includes(splitRef(r)[1])))) out.push('Take the wires off pins 0 and 1 while you upload. The USB cable uses those pins too.')
  return out
}

function upload(code: string): string[] {
  const dht = /#include\s*[<"]DHT\.h/.test(code), rate = /Serial\.begin\s*\(\s*(\d+)/.exec(code)?.[1]
  return [
    'Click Save as .ino on this page. Open the file in the Arduino IDE, and say OK when it wants to make a folder.',
    `Plug in the USB cable. Then choose your board and its port at the top of the window: Arduino Uno.${dht ? ' Open Library Manager, find "DHT sensor library" and install it with everything it asks for.' : ''}`,
    'Click the arrow button (Upload). Wait until it says "Done uploading".',
    rate ? `Open the Serial Monitor at the top right to read what the board says. Choose ${rate} baud.` : 'Your circuit starts by itself. Press the button on the board to start again.',
  ]
}

const TROUBLE: Record<string, [string, string]> = {
  led: ['An LED stays dark', 'Turn it round. Then check that its leg and its resistor are in the same column.'],
  rgbled: ['The colours are wrong', 'Check which leg is the longest. A shared + kind needs 5V there, not GND.'],
  button: ['The button is always pressed', 'Turn it a quarter: its legs are joined in pairs.'],
  potentiometer: ['The knob works backwards', 'Swap the wires of its two outside legs.'],
  ldr: ['The light number never changes', 'Use the pin AO, not DO. Check its 5V and GND.'],
  ir: ['The infrared sensor sees nothing', 'Turn the small screw on it. Black things are hard for it to see.'],
  hcsr04: ['The distance is always 0', 'TRIG and ECHO are probably swapped.'],
  dht11: ['It prints "nan"', 'Check the three wires of the DHT11, and wait two seconds.'],
  buzzer: ['The buzzer only clicks or hums', 'Check that it is a passive buzzer.'],
  servo: ['The servo shakes', 'It needs more power. Check its red and brown wires first.'],
  motor: ['The motor does not turn', 'Is the battery full? Give the motor a small push to test it.'],
  relay: ['The relay clicks, but nothing else happens', 'Check the wires on COM and NO.'],
  nmos: ['The MOSFET does nothing, or gets hot', 'Check G, D and S. It must be a logic level kind.'],
  opamp: ['The chip gets hot', 'Unplug it. It is probably the wrong way round: look for the dot.'],
}
function trouble(p: Project): RealBuild['trouble'] {
  const uno = p.parts.some(x => x.type === 'uno'), code = p.code[0]?.text ?? '', rate = /Serial\.begin\s*\(\s*(\d+)/.exec(code)?.[1]
  return [
    uno ? ['Nothing happens at all', 'Is the ON light of the board lit? If not, try another USB cable: some can only charge.'] : ['Nothing happens at all', 'Is the battery full? Push every leg and wire in all the way.'],
    ...Object.keys(TROUBLE).filter(t => p.parts.some(x => x.type === t)).map(t => TROUBLE[t]),
    ...uno ? [['The upload fails', 'Choose another port, and take the wires off pins 0 and 1.'] as [string, string]] : [],
    ...rate ? [['The Serial Monitor shows strange signs', `Choose ${rate} baud at the bottom of it.`] as [string, string]] : [],
  ]
}

export function realBuild(p: Project): RealBuild {
  const code = p.parts.some(x => x.type === 'uno') ? p.code[0]?.text ?? '' : null
  return { title: p.meta.title.trim() || 'Untitled project', needs: needs(p), places: places(p), joints: joints(p), warnings: warnings(p), code, upload: code === null ? [] : upload(code), trouble: trouble(p) }
}
