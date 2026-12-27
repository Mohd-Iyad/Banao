// Everything a person needs to build the circuit on a real table, worked out from the project itself
import { langOf } from '../python/files'
import { filesOf, importsOf } from '../python/libs'
import { boardIds, codeOf } from '../model/code'
import { partName } from '../editor/words'
import { is32, isAvr } from '../compiler/boards'
import { buildNets } from '../model/nets'
import { type Part, type Project, type Ref, splitRef } from '../model/types'
import { PARTS } from '../parts'
import { boardOf, codePin, isBoard, isBread, plusPins } from '../parts/boards'
import { GATES } from '../parts/chips'
import { bandsOf, ohmsText } from '../parts/resistor-code'
import { cap, end, short, start, the } from './say'

export interface Need { count: number; name: string; detail?: string; /** Not in a usual starter kit */ rare?: boolean }
export interface Placed { id: string; name: string; legs: [leg: string, place: string][]; how: string }
/** `n` is also written on this wire in the drawing */
export interface Joint { n: number; id: string; from: Ref; to: Ref; text: string }
export interface RealBuild {
  title: string; needs: Need[]; places: Placed[]
  joints: { title: string; note: string; list: Joint[] }[]
  warnings: string[]; code: string | null; upload: string[]; python: boolean; /** The boards after the first one */ more: { id: string; name: string; type: string; code: string; upload: string[]; python: boolean }[]; trouble: [see: string, check: string][]
}

/** These come with wires of their own */
const OWN = new Set(['battery9v', 'motor', 'supply', 'siggen'])
const type = (p: Project, r: Ref) => p.parts.find(x => x.id === splitRef(r)[0])?.type ?? ''
const prop = (x: Part, id: string) => x.props?.[id] ?? PARTS[x.type]?.props.find(d => d.id === id)?.default
const uF = (v: number) => v >= 1 ? `${v} µF` : v >= 0.001 ? `${+(v * 1000).toPrecision(3)} nF` : `${+(v * 1e6).toPrecision(3)} pF`
const model = (x: Part, good: string, other: string) => prop(x, 'model') === 'logic' ? `logic level${good}` : `standard${other}`

function need(x: Part): Omit<Need, 'count'>[] {
  switch (x.type) {
    case 'uno': return [{ name: 'Uno board', detail: 'An Arduino Uno, or a board that works like it' }, { name: 'USB cable that fits the board' }]
    case 'nano': return [{ name: 'Nano board', detail: 'An Arduino Nano, or a board that works like it, with its pins soldered on' }, { name: 'USB cable that fits the board', detail: 'It must carry data, not only charge' }]
    case 'mega': return [{ name: 'Mega 2560 board', detail: 'An Arduino Mega 2560, or a board that works like it' }, { name: 'USB cable that fits the board' }]
    case 'esp32': return [{ name: 'ESP32 dev board, 30 pins', detail: 'Often sold as DevKit V1' }, { name: 'USB cable that fits the board', detail: 'It must carry data, not only charge' }]
    case 'esp32s3': return [{ name: 'ESP32-S3 dev board, 44 pins', detail: 'Often sold as ESP32-S3-DevKitC-1' }, { name: 'USB cable that fits the board', detail: 'It must carry data, not only charge' }]
    case 'esp32c3': return [{ name: 'ESP32-C3 dev board, 30 pins', detail: 'Often sold as ESP32-C3-DevKitM-1' }, { name: 'USB cable that fits the board', detail: 'It must carry data, not only charge' }]
    case 'esp8266': return [{ name: 'ESP8266 dev board', detail: 'Often sold as NodeMCU' }, { name: 'USB cable that fits the board', detail: 'It must carry data, not only charge' }]
    case 'breadboard': return [{ name: 'Breadboard', detail: 'Half size, 400 holes' }]
    case 'breadboard63': return [{ name: 'Breadboard, full size', detail: '830 holes, 63 columns' }]
    case 'ledbar': return [{ name: `LED bar with 10 lights, ${prop(x, 'color')}`, detail: 'The kind with 20 legs. Put a resistor on each light', rare: true }]
    case 'hilo': return [{ name: 'Slide switch, 3 legs', detail: 'Middle leg: OUT. Outside legs: VCC and GND' }]
    case 'switches8': return Array.from({ length: 8 }, () => ({ name: 'Slide switch, 3 legs', detail: 'Middle leg: OUT. Outside legs: VCC and GND' }))
    case 'clock': return [{ name: '555 timer chip, or a board such as an Uno', detail: `To make ${prop(x, 'hz')} pulses in a second`, rare: true }]
    case 'hc74': return [{ name: 'D flip-flop chip, 74HC74', detail: 'The kind with 14 legs that fits a breadboard', rare: true }]
    case 'hc73': return [{ name: 'JK flip-flop chip, 74HC73', detail: 'The kind with 14 legs that fits a breadboard', rare: true }]
    case 'hc161': return [{ name: 'Counter chip, 74HC161', detail: 'The kind with 16 legs that fits a breadboard', rare: true }]
    case 'cd4017': return [{ name: 'Ten-step counter chip, CD4017', detail: 'The kind with 16 legs that fits a breadboard', rare: true }]
    case 'cd4511': return [{ name: 'Display driver chip, CD4511', detail: 'The kind with 16 legs that fits a breadboard', rare: true }]
    case 'hc283': return [{ name: 'Adder chip, 74HC283', detail: 'The kind with 16 legs that fits a breadboard', rare: true }]
    case 'pcf8574': return [{ name: 'Pin expander chip, PCF8574', detail: 'The kind with 16 legs that fits a breadboard', rare: true }]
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
    case 'buzzer': return prop(x, 'kind') === 'active' ? [{ name: 'Buzzer, active', detail: 'The kind that beeps by itself' }] : [{ name: 'Buzzer, passive', detail: 'An active buzzer plays only one sound' }]
    case 'servo': return [{ name: 'Small servo, such as SG90' }]
    case 'motor': return [{ name: 'Small DC motor', detail: 'With wires on it' }]
    case 'battery9v': return [{ name: '9 V battery' }, { name: 'Battery clip with wires' }]
    case 'supply': return [{ name: 'Power supply with a voltage knob', rare: true }]
    case 'siggen': return [{ name: 'Signal generator with a cable that ends in two clips', rare: true }]
    case 'npn': return [{ name: 'NPN transistor, such as 2N2222' }]
    case 'pnp': return [{ name: 'PNP transistor, such as 2N2907' }]
    case 'nmos': return [{ name: 'N-type MOSFET', detail: cap(model(x, ', such as IRLZ44N', ', such as IRFZ44N')), rare: true }]
    case 'pmos': return [{ name: 'P-type MOSFET', detail: cap(model(x, '', ', such as IRF9540N')), rare: true }]
    case 'opamp': return [{ name: 'Op-amp chip, such as LM358', rare: true }]
    case 'relay': return [{ name: 'Relay module, 5 V', rare: true }]
    case 'oled': return [{ name: 'OLED screen, 0.96 inch, with 4 pins', detail: '128 x 64 dots, I2C, with the chip SSD1306' }]
    case 'lcd1602': return [{ name: 'Screen, 16 letters by 2 lines, with 4 pins', detail: 'LCD 1602 with an I2C board on its back' }]
    case 'sevenseg': return [{ name: 'Number display, 1 digit, 10 legs', detail: prop(x, 'common') === 'anode' ? 'The kind with a shared + (common anode)' : 'The kind with a shared - (common cathode)' }]
    case 'switch': return [{ name: 'Slide switch, 3 legs' }]
    case 'pir': return [{ name: 'Motion sensor, HC-SR501' }]
    case 'soil': return [{ name: 'Soil sensor, 3 pins', detail: 'The kind without bare metal (capacitive)' }]
    case 'gas': return [{ name: 'Gas sensor module, MQ-2, 4 pins' }]
    case 'lm35': return [{ name: 'Temperature sensor, LM35' }]
    case 'l298n': return [{ name: 'Motor driver module, L298N' }]
    case 'keypad': return [{ name: 'Keypad, 4 x 4 keys, flat', detail: 'With 8 holes at the end of its ribbon' }]
    case 'remote': return [{ name: 'Infrared remote with 17 buttons, and a receiver', detail: 'Often sold together as HX1838' }]
    case 'lcd16': return [{ name: 'Screen, 16 letters by 2 lines, with 16 pins', detail: 'LCD 1602 without an I2C board, pins soldered on' }]
    case 'neopixel': return [{ name: 'Stick with 8 colour lights, WS2812B', detail: 'With wires or pins soldered on' }]
    case 'matrix': return [{ name: 'Dot display, 8 x 8, with the chip MAX7219' }]
    case 'stepper': return [{ name: 'Stepper motor 28BYJ-48 with its driver board', detail: 'The kind for 5 V. The board has the chip ULN2003' }]
    case 'bluetooth': return [{ name: 'Bluetooth module, HC-05 or HC-06' }, { name: 'Android phone with a "Bluetooth terminal" app', detail: 'An iPhone cannot talk to this module' }]
    case 'encoder': return [{ name: 'Rotary encoder module, 5 pins', detail: 'Often sold as KY-040. It turns for ever, a potentiometer does not' }]
    case 'dht22': return [{ name: 'Temperature sensor, DHT22', detail: 'The kind on a small board, 3 pins. It is white' }]
    case 'touch': return [{ name: 'Touch sensor module, TTP223, 3 pins' }]
    case 'speaker': return [{ name: 'MAX98357A amplifier board, I2S', detail: 'It has the seven pins' }, { name: 'Small speaker, 4 or 8 ohm, 3 W', detail: 'Its two wires go into the green screws of the amplifier' }]
    case 'sound': return [{ name: 'Sound sensor module, 4 pins', detail: 'Often sold as KY-037 or KY-038' }]
    case 'flame': return [{ name: 'Flame sensor module, 4 pins', detail: 'Often sold as KY-026' }]
    case 'rain': return [{ name: 'Rain sensor module, with its plate and 4 pins' }]
    case 'joystick': return [{ name: 'Joystick module, 5 pins', detail: 'Often sold as KY-023' }]
    case 'fourdigit': return [{ name: 'Number display, 4 digits, with 4 pins', detail: 'With the chip TM1637, and two dots in the middle' }]
    case 'rtc': return [{ name: 'Clock module, DS3231' }, { name: 'Coin battery for the clock', detail: 'CR2032 or LIR2032: read what fits your module' }]
    case 'wordgen': return [{ name: 'Pattern generator with 8 outputs and a clock', detail: 'A board such as an Uno can do the same work with a small sketch', rare: true }]
    case 'hc595': return [{ name: 'Shift register chip, 74HC595', detail: 'The kind with 16 legs that fits a breadboard' }]
    case 'timer555': return [{ name: '555 timer chip, such as NE555', detail: 'The kind with 8 legs that fits a breadboard', rare: true }]
    case 'hc08': case 'hc32': case 'hc04': case 'hc00': case 'hc86': case 'hc02': { const g = GATES[x.type]; return [{ name: `${g.sign} gate chip, ${g.chip}`, detail: 'The kind with 14 legs that fits a breadboard', rare: true }] }
    case 'zener': return [{ name: `Zener diode, ${prop(x, 'volts')} V, 0.5 W`, rare: true }]
    case 'reg7805': return [{ name: 'Voltage regulator, 7805', detail: 'Often sold as L7805. It has 3 legs', rare: true }]
    case 'lm317': return [{ name: 'Adjustable regulator, LM317', detail: 'It has 3 legs', rare: true }]
    case 'sdcard': return [{ name: 'SD card module (micro SD)', detail: 'The kind that takes 5 V' }, { name: 'Micro SD card', detail: '32 GB or less, formatted as FAT32' }]
    case 'rfid': return [{ name: 'Card reader, RC522, with a card and a tag', detail: 'Pins soldered on' }]
    case 'tilt': return [{ name: 'Tilt sensor module, MPU-6050', detail: 'Often sold as GY-521. Pins soldered on' }]
    case 'ds18b20': return [{ name: 'Thermometer module, DS18B20, 3 pins', detail: 'The kind on a small board. The bare one also needs a 4.7 kΩ resistor' }]
    case 'bme280': return [prop(x, 'chip') === 'bmp280' ? { name: 'Weather sensor module, BMP280', detail: 'The kind for I2C, with a regulator if you use 5 V' } : { name: 'Weather sensor module, BME280, 4 pins', detail: 'Look twice: the cheaper BMP280 has no humidity' }]
    case 'lightmeter': return [{ name: 'Light meter module, BH1750', detail: 'Often sold as GY-302' }]
    case 'currentmeter': return [{ name: 'Current meter module, INA219' }]
    case 'thermistor': return [{ name: 'Heat sensor module with an NTC, 3 pins', detail: '10 kΩ at 25 °C. Often sold as KY-013' }]
    case 'magnet': return [{ name: 'Magnet sensor module (Hall), 3 pins', detail: 'With the chip A3144 or 3144' }, { name: 'Small magnet' }]
    case 'pulse': return [{ name: 'Heartbeat sensor, 3 pins', detail: 'Often sold as Pulse Sensor' }]
    case 'water': return [{ name: 'Water level sensor, 3 pins' }]
    case 'vibration': return [{ name: 'Shake sensor module, SW-420, 3 pins' }]
    case 'force': return [{ name: 'Force pad (FSR 402), 2 legs' }]
    case 'gps': return [{ name: 'GPS module, NEO-6M, with its antenna', detail: 'Pins soldered on' }]
    case 'loadcell': return [{ name: 'Load cell for 5 kg, with the board HX711', detail: 'And two flat plates with screws' }]
    case 'slidepot': return [{ name: `Slide potentiometer module, ${ohmsText(+prop(x, 'ohms')!)}` }]
    case 'dip': return [{ name: 'DIP switch with 8 switches', detail: 'It has 16 legs' }]
    case 'lcd2004': return [{ name: 'Screen, 20 letters by 4 lines, with 4 pins', detail: 'LCD 2004 with an I2C board on its back' }]
    case 'neoring': return [{ name: 'Ring with 16 colour lights, WS2812B', detail: 'With wires or pins soldered on' }]
    case 'nema': return [{ name: 'Stepper motor NEMA 17, for 12 V and 0.4 A, 4 wires', detail: 'A bigger one works too, but set the driver for it' }]
    case 'a4988': return [{ name: 'Step driver module, A4988, with its heat sink', detail: 'Pins soldered on' }, { name: 'Capacitor, 100 µF, 35 V', detail: 'Between VMOT and GND, close to the driver' }]
    case 'l293d': return [{ name: 'Motor chip, L293D', detail: 'The kind with 16 legs that fits a breadboard' }]
    case 'pca9685': return [{ name: 'Servo board with 16 outputs, PCA9685' }]
    case 'hc165': return [{ name: 'Input chip, 74HC165', detail: 'The kind with 16 legs that fits a breadboard' }]
    case 'ads1115': return [{ name: 'Measuring board, ADS1115', detail: 'Look twice: the ADS1015 is less exact' }]
    case 'nokia': return [{ name: 'Phone screen, Nokia 5110, on a board with 8 pins' }]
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
  const rank = (x: Part) => isBoard(x.type) ? 0 : isBread(x.type) ? 1 : 2
  for (const x of [...p.parts].sort((a, b) => rank(a) - rank(b) || a.type.localeCompare(b.type))) need(x).forEach(n => add(n))
  const own = ownWires(p); let plain = 0, socket = 0
  for (const w of p.wires) {
    if (own.has(w.id)) continue
    if ([w.from, w.to].some(r => ['esp32', 'esp8266', 'esp32s3', 'esp32c3', 'lcd1602', 'oled', 'lcd16', 'matrix', 'stepper', 'bluetooth', 'remote', 'neopixel', 'joystick', 'fourdigit', 'rtc', 'rfid', 'sdcard', 'loadcell', 'lcd2004', 'neoring', 'nema', 'pca9685', 'nokia'].includes(type(p, r)) || (type(p, r) === 'relay' && ['VCC', 'GND', 'IN'].includes(splitRef(r)[1])) || (type(p, r) === 'l298n' && /^(IN|EN)/.test(splitRef(r)[1])))) socket++; else plain++
  }
  add({ name: 'Jumper wire, pin to pin' }, plain); add({ name: 'Jumper wire, pin to socket' }, socket)
  return out
}

/** The leg beside the dot */
const DOT: Record<string, string> = { hc74: '1CLR', hc73: '1CLK', hc161: 'CLR', cd4017: 'Q5', cd4511: 'B', hc283: 'S1', pcf8574: 'A0' }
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
    case 'force': return 'Either way round is fine. Press on the round part, and do not bend its tail.'
    case 'currentmeter': return 'The current goes in at VIN+ and out at VIN-, on its way to the part you measure. It can take 26 V, and 3.2 A.'
    case 'gps': return 'Put its antenna near a window, with the flat side up. The first time it can take many minutes until it finds its place.'
    case 'loadcell': return 'It stays on the table. Screw it down at one end only, so that the other end can bend. Red, black, white and green go to E+, E-, A- and A+.'
    case 'dip': return `It goes across the middle gap. Switch 1 is at ${at('1a') || 'the left'}. The side with ON is closed.`
    case 'neoring': return 'Use the pin DIN, or IN. On an ESP board the first light can flicker, because 3.3 V is a little low for it.'
    case 'ldr': case 'ir': case 'hcsr04': case 'dht11': case 'pir': case 'soil': case 'gas': case 'encoder': case 'dht22': case 'touch': case 'speaker': case 'sound': case 'flame': case 'rain': case 'ds18b20': case 'bme280': case 'lightmeter': case 'thermistor': case 'magnet': case 'pulse': case 'water': case 'vibration': case 'slidepot': return 'Read the names printed beside the pins. On your sensor they can be in another order.'
    case 'buzzer': return 'The + is marked on top. It is the longer leg.'
    case 'npn': case 'pnp': return 'The order of the legs is not the same for every kind. Look at the drawing on the packet.'
    case 'nmos': case 'pmos': return 'Hold it with the writing towards you. From left to right the legs are G, D, S.'
    case 'opamp': return `It goes across the middle gap. The dot marks the leg in ${at('1OUT') || 'the first hole'}.`
    case 'servo': return 'Its brown or black wire is GND, red is power, orange or yellow is the signal.'
    case 'relay': return 'It stays on the table. Read the names printed on it: they can be in another order.'
    case 'motor': return 'It stays on the table. If it spins the wrong way, swap its two wires.'
    case 'battery9v': return 'It stays on the table. Clip it on last.'
    case 'supply': case 'siggen': return 'It stays on the table, switched off.'
    case 'esp32': return 'Put it down with the USB socket on the left. It may print D4 where Banao says 4, and VP, VN, RX0, TX0, RX2, TX2 for pins 36, 39, 3, 1, 16 and 17.'
    case 'esp32s3': return 'Put it down with the USB sockets on the left. It has two: use the one that says UART. It prints 5V where Banao says VIN, and TX and RX for pins 43 and 44.'
    case 'esp32c3': return 'Put it down with the USB socket on the left. It prints 5V where Banao says VIN, and TX and RX for pins 21 and 20.'
    case 'esp8266': return 'Put it down with the USB socket on the left, and read the names printed beside the pins.'
    case 'oled': return 'It stays on the table. Read the names of the pins: on some screens GND and VCC have changed places.'
    case 'lcd1602': case 'lcd2004': return 'It stays on the table. If you see no letters, turn the small screw on its back.'
    case 'sevenseg': return 'It goes across the middle gap, with the dot at the bottom right.'
    case 'switch': return 'The middle leg is joined to the side that the slider is on.'
    case 'lm35': return 'Hold it with the flat side towards you. From left to right the legs are +, OUT, GND. The wrong way round, it gets very hot.'
    case 'l298n': return 'It stays on the table. Leave the small caps (jumpers) on, except on ENA and ENB if you connect wires there.'
    case 'keypad': return 'It stays on the table. With the keys towards you, the wires from left to right are R1 to R4, then C1 to C4. If the letters come out mixed, turn the plug round.'
    case 'remote': return 'The receiver needs its round side free, to see the light. Read the names of its pins: they can be in another order. Pull the plastic strip out of the remote first.'
    case 'lcd16': return 'It stays on the table. Pin 1 (VSS) and pin 16 (K) are marked on it. Turn the knob until you see the letters well.'
    case 'neopixel': return 'Use the side with DIN, or IN. The other side does nothing. On an ESP board the first light can flicker, because 3.3 V is a little low for it.'
    case 'matrix': return 'Use the side with DIN. The side with DOUT is for a second display. If the picture lies on its side, turn the display.'
    case 'nema': return 'It stays on the table. Two wires belong to one coil: if the shaft gets hard to turn when you join them, they are a pair.'
    case 'a4988': return `It goes across the middle gap, with ENABLE in ${at('ENABLE') || 'the first hole'}. Turn its small screw until the motor runs well but does not get hot. Never pull out a motor wire while it has power.`
    case 'l293d': return `It goes across the middle gap. The dot marks the leg EN1 in ${at('EN1') || 'the first hole'}. All four GND legs belong on GND: they also cool the chip.`
    case 'pca9685': return 'It stays on the table. The plugs of the servos fit on its pins: the brown wire is at the edge. Power for the servos goes to the two screws.'
    case 'hc165': return `It goes across the middle gap. The dot marks the leg PL in ${at('PL') || 'the first hole'}. CE goes to GND.`
    case 'ads1115': return 'Read the names printed beside the pins. On your board they can be in another order.'
    case 'nokia': return 'It stays on the table. It is made for 3.3 V. On an Uno, put a 10 kΩ resistor in each wire from a pin.'
    case 'stepper': return 'Push the white plug of the motor into the driver board. It fits only one way.'
    case 'bluetooth': return 'It stays on the table. Join it to the phone in the Bluetooth settings first. The code is usually 1234 or 0000.'
    case 'joystick': return 'It stays on the table. Hold it with the pins on the left, as in the drawing. Turned another way, up, down, left and right change places.'
    case 'fourdigit': return 'It stays on the table. Read the names printed beside the pins: they can be in another order.'
    case 'rtc': return 'It stays on the table. Put its battery in with the + side up, so that it keeps the time.'
    case 'wordgen': return 'It stays on the table. Join its GND to the GND of the circuit, and give it the same volts as the chips.'
    case 'hc595': return `It goes across the middle gap. The dot marks the leg in ${at('QB') || 'the first hole'}. OE goes to GND, and SRCLR to 5V.`
    case 'timer555': return `It goes across the middle gap. The dot marks the leg in ${at('GND') || 'the first hole'}.`
    case 'hc08': case 'hc32': case 'hc04': case 'hc00': case 'hc86': case 'hc02': return `It goes across the middle gap. The dot marks the leg in ${at('1A') || 'the first hole'}. Join the inputs of the gates that you do not use to GND.`
    case 'hc73': return `It goes across the middle gap. The dot marks the leg in ${at('1CLK') || 'the first hole'}. Be careful: its power goes to leg 4, and GND to leg 11.`
    case 'hc74': case 'hc161': case 'cd4017': case 'cd4511': case 'hc283': return `It goes across the middle gap. The dot marks the leg in ${at(DOT[x.type]) || 'the first hole'}. No input may stay empty: join each to a signal, to the + or to GND.`
    case 'pcf8574': return `It goes across the middle gap. The dot marks the leg in ${at('A0') || 'the first hole'}. Put a 4.7 kΩ resistor from SDA to the +, and another from SCL to the +.`
    case 'ledbar': return 'It goes across the middle gap. The corner that is cut off marks light 1. If nothing lights up, turn it round.'
    case 'hilo': case 'switches8': return 'Join the middle leg of each switch to the input, and its outside legs to the + and to GND.'
    case 'clock': return 'You can make this signal with a 555 timer, or with a board that switches a pin HIGH and LOW.'
    case 'zener': return `The end with the stripe goes in ${at('K') || 'the + side'}. A normal diode looks almost the same, so read the tiny letters on it.`
    case 'reg7805': return 'Hold it with the writing towards you. From left to right the legs are IN, GND, OUT.'
    case 'lm317': return 'Hold it with the writing towards you. From left to right the legs are ADJ, OUT, IN. That is not the same as a 7805.'
    case 'sdcard': return 'It stays on the table. Push the card in before you plug in the USB cable. A real card keeps its files when the power is off.'
    case 'rfid': return 'It stays on the table. Its pins have no 5 V: the power goes to 3.3V. Hold the card flat, less than 3 cm above it.'
    case 'tilt': return 'Push it in with the names towards you. When it lies flat, it feels no tilt.'
    case 'nano': return `It goes across the middle gap, with the USB socket on the left. ${at('12') ? `Pin 12 goes in ${at('12')}. ` : ''}Push both sides down slowly and evenly.`
    case 'uno': case 'mega': return 'Put it down with the USB socket on the left, as in the drawing.'
    case 'breadboard': case 'breadboard63': return `${x.type === 'breadboard63' ? 'On some large ones the + and - lines have a gap in the middle. Then join the two halves with wires. ' : ''}Hole a1 ${p.parts.some(y => isBoard(y.type) && !y.leads) ? 'is on the left, on the side away from the board' : 'is on the left, at the bottom'}. The + line is red, the - line is blue or black.`
    default: return ''
  }
}
function places(p: Project): Placed[] {
  const rank = (x: Part) => isBoard(x.type) && !x.leads ? 0 : isBread(x.type) ? 1 : isBoard(x.type) ? 1.5 : x.leads ? 2 : 3
  return [...p.parts].sort((a, b) => rank(a) - rank(b)).map(x => ({
    id: x.id, name: cap(short(p, x.id)), how: how(x, p),
    legs: (PARTS[x.type]?.pins ?? []).flatMap((q): [string, string][] => x.leads?.[q.id] ? [[q.name, end(p, x.leads[q.id]).replace(/ on the breadboard$/, '')]] : []),
  }))
}

const plus = (p: Project, r: Ref) => { const [, pin] = splitRef(r), t = type(p, r); return isBoard(t) ? pin === 'IOREF' || plusPins(t).includes(pin.replace(/\.\d$/, '')) : (t === 'battery9v' || t === 'supply') && pin === '+' }
const minus = (p: Project, r: Ref) => { const [, pin] = splitRef(r), t = type(p, r); return isBoard(t) ? pin.startsWith('GND') : (t === 'battery9v' || t === 'supply' || t === 'siggen') && pin === '-' }

function joints(p: Project): RealBuild['joints'] {
  const own = ownWires(p), nets = buildNets(p, PARTS), kind = p.wires.map(w => {
    const g = nets.groups[nets.of(w.from)] ?? []
    if ([w.from, w.to].some(r => ['battery9v', 'supply', 'siggen'].includes(type(p, r)) && splitRef(r)[1] === '+')) return 3
    return g.some(r => minus(p, r)) ? 0 : g.some(r => plus(p, r)) ? 1 : 2
  })
  const supply = p.parts.some(x => x.type === 'battery9v') ? 'battery' : !p.parts.some(x => x.type === 'supply') && p.parts.some(x => x.type === 'siggen') ? 'signal generator' : 'power supply', first = (r: Ref) => isBoard(type(p, r)) ? 0 : /^[tb][pn]/.test(splitRef(r)[1]) ? 1 : 2; let n = 0
  const words: [string, string][] = [
    ['Ground wires', 'These are the way back for the electricity.'], ['Power wires', 'These bring the + to the parts.'], ['The other wires', 'These carry the signals.'], [`Last: the ${supply}`, 'Check everything above once more before you add this.'],
  ]
  return words.map(([title, note], k) => ({ title, note, list: p.wires.filter((_, i) => kind[i] === k).map(w => ({ w, a: first(w.from) <= first(w.to) ? w.from : w.to })).sort((x, y) => first(x.a) - first(y.a)).map(({ w, a }): Joint => {
    const b = a === w.from ? w.to : w.from; return { n: ++n, id: w.id, from: a, to: b, text: `${start(p, a)} to ${end(p, b)}, ${own.has(w.id) ? 'its own' : w.color} wire` }
  }) })).filter(g => g.list.length)
}

function warnings(p: Project): string[] {
  const has = (...t: string[]) => p.parts.some(x => t.includes(x.type)), nets = buildNets(p, PARTS), out: string[] = [], legs = (x: Part) => PARTS[x.type].pins.map(q => nets.groups[nets.of(`${x.id}:${q.id}`)])
  const uno = !!boardOf(p), esp = has('esp32', 'esp8266', 'esp32s3', 'esp32c3'), battery = p.parts.find(x => x.type === 'battery9v' || x.type === 'supply' || x.type === 'siggen')
  out.push(`Unplug the ${uno ? 'USB cable' : 'battery'}${uno && battery ? ` and the ${short(p, battery.id)}` : ''} before you move a wire or a part.`)
  const pinned = p.parts.find(x => x.type === 'motor' && legs(x).some(g => g.some(r => codePin(type(p, r), splitRef(r)[1]))))
  if (pinned) out.push('Do not build this as it is. The motor is wired straight to a pin of the board, and that can damage the board. It needs a MOSFET or a relay.')
  else if (has('motor') && uno) { const sw = p.parts.find(x => ['nmos', 'pmos', 'npn', 'pnp', 'relay', 'l298n', 'l293d'].includes(x.type)); out.push(`Never connect a motor straight to a pin. It needs more electricity than a pin can give.${sw ? ` Here ${the(p, sw.id)} switches it.` : ''}`) }
  if (has('diode') && has('motor')) out.push('Do not leave out the diode beside the motor. It catches the voltage spike when the motor stops.')
  if (has('led', 'rgbled')) out.push(`Never leave out the resistor of an LED.${uno ? ' It keeps the LED and the pin safe.' : ''}`)
  if (esp) out.push('The pins of this board can only take 3.3 V. Never put 5 V on them. Give sensors 3V3 when they work with it, and use two resistors for a signal of 5 V.')
  if (esp) out.push('One pin should give 12 mA at most. That is enough for an LED with its resistor, not for motors or lamps.')
  else if (uno) out.push('One pin should give 20 mA at most, and all pins together 200 mA. That is enough for a few LEDs, not for motors or lamps.')
  if (battery) {
    const minusNet = nets.of(`${battery.id}:-`), joined = uno && nets.groups[minusNet].some(r => isBoard(type(p, r))), b = the(p, battery.id)
    if (uno) out.push(joined ? `GND on the board and the - of ${b} are joined on purpose. Without that, the signal does not work.` : `The circuit of ${b} stays apart from the board. Do not join the two.`)
    if (battery.type === 'battery9v') out.push(`${uno ? `The + of the battery never goes to ${esp ? '3V3' : '5V, 3.3V'} or a number pin. It is too strong for them. ` : ''}Do not let the two battery wires touch each other: they get very hot.`)
    else out.push('Set the voltage and a low amp limit first. Then connect the wires.')
  }
  if (has('flame')) out.push('Test the flame sensor only with a grown-up. The light of a TV remote works too, without any fire.')
  if (has('rain')) out.push('Only the plate may get wet. Keep the small board and the Arduino dry.')
  if (has('gas')) out.push('The gas sensor gets hot. Do not trust it to keep you safe: a real gas alarm is a different thing.')
  if (has('relay')) out.push('Use the relay only with batteries. Never connect it to the electricity from the wall. That can kill.')
  if (has('neoring')) out.push('Sixteen lights on full white want 0.8 A. That is more than a USB cable can give, so start with setBrightness(40).')
  if (has('pulse')) out.push('A heartbeat sensor of this kind is a toy, not a tool for a doctor. Never decide about your health with it.')
  if (has('water')) out.push('Only the lower part of the water sensor, with the lines, may get wet.')
  if (has('neopixel')) out.push('Eight lights on full white want 0.4 A. That is all a USB cable can give, so start with setBrightness(50).')
  if (has('stepper')) out.push('The stepper motor and its board get warm. That is normal. Take the power off when you are done.')
  if (has('rfid')) out.push('The card reader needs 3.3 V. On 5 V it breaks. Check that wire twice before you plug in the USB cable.')
  if (has('rtc')) out.push('Keep the coin battery of the clock away from small children. Never try to charge a CR2032.')
  if (has('servo')) out.push('A servo that has to push hard needs more than USB can give. If the board restarts, give the servo its own 5 V supply and join the two GNDs.')
  if (has('reg7805', 'lm317')) out.push('A regulator can get very hot. Do not touch its metal side while it works.')
  if (has('ecap')) out.push('A capacitor with + and - can burst if it is the wrong way round. Check its stripe.')
  if (p.wires.some(w => [w.from, w.to].some(r => (isAvr(type(p, r) ?? '') && ['0', '1'].includes(splitRef(r)[1])) || (type(p, r) === 'esp32' && ['1', '3'].includes(splitRef(r)[1])) || (type(p, r) === 'esp8266' && ['TX', 'RX'].includes(splitRef(r)[1])) || (type(p, r) === 'esp32s3' && ['43', '44'].includes(splitRef(r)[1])) || (type(p, r) === 'esp32c3' && ['20', '21'].includes(splitRef(r)[1]))))) out.push('Take the wires off pins ' + SERIAL[boardOf(p)!.type] + ' while you upload. The USB cable uses those pins too.')
  return out
}

const SERIAL: Record<string, string> = { uno: '0 and 1', nano: '0 and 1', mega: '0 and 1', esp32: '1 and 3', esp8266: 'TX and RX', esp32s3: '43 and 44', esp32c3: '20 and 21' }
const BOARD_NAME: Record<string, string> = { uno: 'Arduino Uno', nano: 'Arduino Nano', mega: 'Arduino Mega or Mega 2560', esp32: 'DOIT ESP32 DEVKIT V1', esp8266: 'NodeMCU 1.0 (ESP-12E Module)', esp32s3: 'ESP32S3 Dev Module', esp32c3: 'ESP32C3 Dev Module' }
/** Libraries that do not come with the Arduino IDE: the header, and the name in the Library Manager */
const EXTRA: [RegExp, string][] = [[/[<"]DHT\.h/, '"DHT sensor library" and install it with everything it asks for'], [/[<"]LiquidCrystal_I2C\.h/, '"LiquidCrystal I2C" and install it'], [/[<"]Adafruit_SSD1306\.h/, '"Adafruit SSD1306" and install it with everything it asks for'], [/[<"]U8[gx][28]lib\.h/, '"U8g2" by oliver and install it'], [/[<"]Bounce2\.h/, '"Bounce2" and install it'], [/[<"]ezButton\.h/, '"ezButton" and install it'], [/[<"]TimerOne\.h/, '"TimerOne" and install it'], [/[<"]NewPing\.h/, '"NewPing" and install it'], [/[<"]ESP32Servo\.h/, '"ESP32Servo" and install it'],
  [/[<"]OneWire\.h/, '"OneWire" by Paul Stoffregen and install it'], [/[<"]DallasTemperature\.h/, '"DallasTemperature" by Miles Burton and install it with everything it asks for'], [/[<"]Adafruit_BME280\.h/, '"Adafruit BME280" and install it with everything it asks for'], [/[<"]Adafruit_BMP280\.h/, '"Adafruit BMP280" and install it with everything it asks for'], [/[<"]HX711\.h/, '"HX711 Arduino Library" by Bogdan Necula and install it'],
  [/[<"]Adafruit_PWMServoDriver\.h/, '"Adafruit PWM Servo Driver Library" and install it with everything it asks for'], [/[<"]Adafruit_ADS1X15\.h/, '"Adafruit ADS1X15" and install it with everything it asks for'], [/[<"]Adafruit_PCD8544\.h/, '"Adafruit PCD8544 Nokia 5110 LCD library" and install it with everything it asks for'],
  [/[<"]BH1750\.h/, '"BH1750" by Christopher Laws and install it'], [/[<"]Adafruit_INA219\.h/, '"Adafruit INA219" and install it with everything it asks for'], [/[<"]TinyGPS(Plus|\+\+)\.h/, '"TinyGPSPlus" by Mikal Hart and install it'],
  [/[<"]RTClib\.h/, '"RTClib" by Adafruit and install it with everything it asks for'], [/[<"]TM1637Display\.h/, '"TM1637" by Avishay Orpaz and install it'], [/[<"]MFRC522\.h/, '"MFRC522" and install it'], [/[<"]MPU6050\.h/, '"MPU6050" by Electronic Cats and install it'], [/[<"]Adafruit_MPU6050\.h/, '"Adafruit MPU6050" and install it with everything it asks for'], [/[<"]FastLED\.h/, '"FastLED" and install it'], [/[<"]AccelStepper\.h/, '"AccelStepper" and install it'], [/[<"]Encoder\.h/, '"Encoder" by Paul Stoffregen and install it'],
  [/[<"]Keypad\.h/, '"Keypad" by Mark Stanley and install it'], [/[<"]IRremote\.h/, '"IRremote" and install it'], [/[<"]Adafruit_NeoPixel\.h/, '"Adafruit NeoPixel" and install it'], [/[<"]LedControl\.h/, '"LedControl" and install it'], [/[<"]ArduinoJson\.h/, '"ArduinoJson" and install it']]
/** For a real board with MicroPython. Thonny also puts MicroPython on a new board. */
function uploadPython(code: string, board: string): string[] {
  const own = importsOf(code).flatMap(filesOf)
  return [
    `Click Save as .py on this page.${own.length ? ` You also get ${own.map(n => `${n}.py`).join(' and ')}: libraries that your code needs.` : ''}`,
    'Get the free program Thonny from thonny.org and open it. Plug in the USB cable.',
    'Only the first time: in Thonny open Tools, Options, Interpreter. Choose MicroPython (ESP32), then click Install or update MicroPython. Choose your port, ' + { esp32: 'ESP32 and "Espressif ESP32 / WROOM"', esp32s3: 'ESP32-S3 and "Espressif ESP32-S3"', esp32c3: 'ESP32-C3 and "Espressif ESP32-C3"' }[board as 'esp32'] + ', and click Install.',
    ...own.length ? [`Open ${own.map(n => `${n}.py`).join(' and ')} in Thonny. Click File, Save as, MicroPython device, and keep the same name.`] : [],
    'Open your code in Thonny. Click File, Save as, MicroPython device, and call it main.py. With this name it starts each time the board gets power.',
    'Click the green Run button. What the program prints shows at the bottom.',
  ]
}
function upload(code: string, board: string, python = false): string[] {
  if (python) return uploadPython(code, board)
  const libraries = EXTRA.filter(([r]) => r.test(code)).map(([, s]) => ` Open Library Manager, find ${s}.`).join(''), maker = is32(board) ? 'esp32 by Espressif' : board === 'esp8266' ? 'esp8266' : ''
  const rate = /Serial\.begin\s*\(\s*(\d+)/.exec(code)?.[1]
  return [
    'Click Save as .ino on this page. Open the file in the Arduino IDE, and say OK when it wants to make a folder.',
    ...maker ? [`Only the first time: open Boards Manager, find "${maker}" and install it.${board === 'esp8266' ? ' It needs a web address in the settings first: a grown-up can look for "ESP8266 Boards Manager".' : ''}`] : [],
    `Plug in the USB cable. Then choose your board and its port at the top of the window: ${BOARD_NAME[board]}.${libraries}`,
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
  oled: ['The screen stays black', 'Check that SDA and SCL are not swapped. If that does not help, change 0x3C in the code to 0x3D.'],
  lcd1602: ['The screen is lit, but shows no letters', 'Turn the small screw on its back. If that does not help, change 0x27 in the code to 0x3F.'],
  sevenseg: ['The wrong bars light up', 'Check the wires of the bars one by one, and which kind of display you have.'],
  pir: ['The motion sensor is always on', 'Wait a minute after switching on, and hold still. Then turn its two screws to the left.'],
  soil: ['The soil number never changes', 'Push the sensor into the earth up to the line. Check its three wires.'],
  gas: ['The gas number jumps around', 'It has to warm up. Wait a few minutes.'],
  lm35: ['The temperature is far too high', 'Unplug it. It is probably the wrong way round.'],
  l298n: ['The motor driver does nothing', 'Is the battery on 12V and GND? Join its GND to GND on the board too.'],
  keypad: ['The wrong keys come out', 'The plug is probably the other way round, or two wires are swapped.'],
  remote: ['The remote does nothing', 'Look at its front with a phone camera: you should see it flash. Other remotes send other numbers: print them first.'],
  ds18b20: ['The temperature is -127, or 85', '-127: the sensor does not answer, so check DQ. 85: the code read it before it had measured.'],
  bme280: ['The weather sensor is not found', 'Try the address 0x77 in the code. Check SDA and SCL too.'],
  lightmeter: ['The light meter says -1 or -2', 'It does not answer. Check SDA and SCL.'],
  currentmeter: ['The current is always 0', 'The current must go in at VIN+ and out at VIN-. Is the - of the other supply on GND too?'],
  thermistor: ['It gets colder when you warm it', 'On some boards the resistor and the sensor have changed places. Swap VCC and GND.'],
  pulse: ['The heartbeat jumps about', 'Hold your finger still, and do not press hard.'],
  gps: ['The GPS never finds its place', 'Go outside or to a window, and wait. TX of the GPS goes to the pin where the board listens.'],
  loadcell: ['The weight is wrong', 'Every scale needs its own number: weigh something that you know, and change set_scale.'],
  lcd2004: ['The screen is lit, but shows no letters', 'Turn the small screw on its back. If that does not help, change 0x27 in the code to 0x3F.'],
  neoring: ['The ring stays dark', 'Is the wire on DIN, not on DOUT? Check 5V and GND too.'],
  lcd16: ['The screen shows only boxes, or nothing', 'Nothing: turn the knob. A row of boxes: check RS, E and D4 to D7, and that RW is on GND.'],
  neopixel: ['The lights stay dark', 'Are the wires on the side with DIN? Check 5V and GND too.'],
  matrix: ['The dot display stays dark', 'Check DIN, CS and CLK. The code must call shutdown(0, false).'],
  stepper: ['The motor hums, but does not turn', 'In the code the pins go in the order IN1, IN3, IN2, IN4.'],
  bluetooth: ['The phone cannot talk to the board', 'TXD goes to the pin that listens (RX), and RXD to the one that talks (TX). Only one phone at a time can join.'],
  encoder: ['The number goes the wrong way', 'Swap the wires of CLK and DT.'],
  dht22: ['It prints "nan"', 'Check its three wires, and that the code says DHT22 and not DHT11.'],
  speaker: ['The speaker is silent or crackles', 'Check the three pin numbers in the code, and keep the wires short.'],
  sound: ['It does not hear a clap', 'Turn the small screw on it slowly, until its light just goes out.'],
  flame: ['It sees fire in the sun', 'Sunlight and old light bulbs look like fire to it. Turn it away from the window.'],
  joystick: ['The joystick moves the wrong way', 'Turn it so that its pins are on the left, or swap the wires of VRx and VRy.'],
  fourdigit: ['The number display stays dark', 'Are CLK and DIO swapped? The code must call setBrightness.'],
  rtc: ['The clock shows the wrong time', 'Set it once with rtc.adjust(DateTime(F(__DATE__), F(__TIME__))); in setup. Then take that line out again.'],
  nema: ['The big motor hums or shakes', 'A pair of its wires is mixed up. Swap the wire on 1B with the one on 2A, and try again.'],
  a4988: ['The step driver does nothing', 'Join RESET and SLEEP. Check VDD, and the battery on VMOT.'],
  l293d: ['The motor chip does nothing', 'It needs both: 5V on VCC1, and the battery on VCC2. EN1 must be HIGH.'],
  pca9685: ['The servos do not move', 'They need their own power on V+. Check SDA and SCL too.'],
  hc165: ['The buttons are mixed up', 'D7 comes out first. Check PL and CP, and connect CE to GND.'],
  ads1115: ['The measuring board always says the same', 'Check SDA, SCL and the address, and that all parts share GND.'],
  nokia: ['The phone screen stays empty', 'Try another contrast, from 40 to 60, in begin or setContrast.'],
  wordgen: ['The rows come out mixed up', 'Check the order of D0 to D7. D0 is worth 1, and D7 is worth 128.'],
  hc595: ['The wrong LEDs light up', 'Check SER, SRCLK and RCLK. Two of them are often swapped. OE must go to GND, and SRCLR to 5V.'],
  sdcard: ['The card is not found', 'Check MISO, MOSI, SCK and CS. Then take the card out and push it in again. It must be formatted as FAT32.'],
  rfid: ['The reader does not see the card', 'Check all seven wires. SDA goes to pin 10 on an Uno, and RST to the pin in the code.'],
  tilt: ['The tilt numbers are all 0', 'Check that SDA and SCL are not swapped.'],
  relay: ['The relay clicks, but nothing else happens', 'Check the wires on COM and NO.'],
  nmos: ['The MOSFET does nothing, or gets hot', 'Check G, D and S. It must be a logic level kind.'],
  opamp: ['The chip gets hot', 'Unplug it. It is probably the wrong way round: look for the dot.'],
  timer555: ['The 555 timer does nothing', 'Look for the dot: is it the right way round? RESET and VCC go to the +. TRIG and THR go to the capacitor.'],
  ...Object.fromEntries(Object.keys(GATES).map((t): [string, [string, string]] => [t, ['The gate gives the wrong answer', 'Every input needs a wire. An input with a button also needs a 10 kΩ resistor to GND.']])),
  hc74: ['The flip-flop does nothing', 'PRE and CLR must go to the +. The bit is copied only when CLK goes from LOW to HIGH.'],
  hc73: ['The flip-flop does nothing', 'Its power goes to leg 4 and GND to leg 11. CLR must go to the +.'],
  hc161: ['The counter stays at 0, or does not count', 'CLR, LOAD, ENP and ENT must all go to the +. A button as a clock can count many times: use a clock without bounces.'],
  cd4017: ['The lights skip steps', 'A button bounces and counts more than once. INH and RST must go to GND.'],
  cd4511: ['The display stays dark, or shows 8', 'LT and BL must go to the +, and LE to GND. The display must be the kind with a shared -.'],
  hc283: ['The answer is wrong', 'Check the order of A0 to A3 and B0 to B3. CIN must go to GND.'],
  pcf8574: ['The code does not find the pin expander', 'Its address is 0x20 when A0, A1 and A2 go to GND. A PCF8574A starts at 0x38. Check SDA and SCL.'],
  ledbar: ['Some lights of the LED bar stay dark', 'Turn the bar round. Then check the resistor of each light.'],
  zener: ['The Zener diode does not hold the voltage', 'Turn it round: its stripe goes towards the +. It needs a resistor before it.'],
  reg7805: ['The 7805 does not give 5 V', 'Check the order of its legs. It needs 7 V or more on IN, so an old battery is not enough.'],
  lm317: ['The LM317 gives the wrong voltage', 'Check the order of its legs. Then check the two resistors on ADJ.'],
}
function trouble(p: Project): RealBuild['trouble'] {
  const board = boardOf(p), uno = !!board, code = p.code[0]?.text ?? '', rate = /Serial\.begin\s*\(\s*(\d+)/.exec(code)?.[1]
  return [
    uno ? ['Nothing happens at all', 'Is the ON light of the board lit? If not, try another USB cable: some can only charge.'] : ['Nothing happens at all', 'Is the battery full? Push every leg and wire in all the way.'],
    ...Object.keys(TROUBLE).filter(t => p.parts.some(x => x.type === t)).map(t => TROUBLE[t]),
    ...uno ? [['The upload fails', `Choose another port, and take the wires off pins ${SERIAL[board!.type]}.${board!.type === 'nano' ? ' For many boards you must also open Tools, Processor, and choose ATmega328P (Old Bootloader).' : isAvr(board!.type) ? '' : ' If it keeps saying "Connecting", hold the BOOT or FLASH button on the board.'}`] as [string, string]] : [],
    ...rate ? [['The Serial Monitor shows strange signs', `Choose ${rate} baud at the bottom of it.`] as [string, string]] : [],
  ]
}

export function realBuild(p: Project): RealBuild {
  const board = boardOf(p), code = board ? p.code[0]?.text ?? '' : null, python = langOf(p) === 'python'
  return { title: p.meta.title.trim() || 'Untitled project', needs: needs(p), places: places(p), joints: joints(p), warnings: warnings(p), code, upload: code === null ? [] : upload(code, board!.type, python), python, more: boardIds(p).slice(1).map(id => { const own = codeOf(p, id), py = langOf(p, id) === 'python', kind = p.parts.find(x => x.id === id)!.type; return { id, name: partName(p, PARTS, id), type: kind, code: own, python: py, upload: upload(own, kind, py) } }), trouble: trouble(p) }
}
