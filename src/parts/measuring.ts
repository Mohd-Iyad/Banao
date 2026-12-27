// Sensors that talk: one-wire thermometer, weather, light meter, current meter, scale and GPS. And small boards with one voltage: heat, magnet, heartbeat, water, shaking, and a force pad.
import type { PartDef, PinDef } from './def'
import { BLUE, BOARD, BREAD, CREAM, FROST, GLOW, GREEN, INK, METAL, NAVY, PLASTIC, RED, SKY, TAN, type Tones, YELLOW } from './palette'
import { cable, chipResistor, circ, glow, group, headerDown, headerSide, lamp, lead, mountHole, path, pcb, rect, scorch, smallChip, text } from './svg'
import { num, set, show, showBroken } from './live'

const share = (v: unknown) => Math.min(1, Math.max(0, num(v as number)))
export const ground = 'Connect it to GND on the board.', SDA = 'Connect it to A4 on an Uno, 21 on an ESP32 (8 on an S3 or C3), or D2 on an ESP8266.', SCL = 'Connect it to A5 on an Uno, 22 on an ESP32 (9 on an S3 or C3), or D1 on an ESP8266.', EITHER = 'Connect it to 5V on an Uno, or to 3V3 on an ESP board.'
export type Leg = [id: string, name: string, help: string, role: PinDef['role']]
export const GND: Leg = ['GND', 'GND (ground)', ground, 'ground'], VCC: Leg = ['VCC', 'VCC (power)', 'Power for the sensor. ' + EITHER, 'power']
export const BUS: Leg[] = [['SCL', 'SCL (clock)', 'Keeps time for the data. ' + SCL, 'signal'], ['SDA', 'SDA (data)', 'The numbers come out here. ' + SDA, 'signal']]
const MEASURE = 'Connect it to a pin that measures, like A0.'
/** Legs side by side at the lower edge. The first one is 2 holes from the left. */
const row = (h: number, legs: Leg[]): PinDef[] => legs.map(([id, name, help, role], i) => ({ id, name, help, role, at: [2 + i, h - .5] }))
/** A small board, w by h holes with its legs. The 3D models use the same numbers. */
export const small = (w: number, h: number, tone: Tones, names: string[], inner: string) => pcb(.75, .75, w * 10 - 1.5, h * 10 - 16, 4, tone) + inner + headerDown(names, 20, h * 10 - 23, h * 10 - 5)
export const base = (w: number, h: number, legs: Leg[]) => ({ size: [w, h] as [number, number], anchor: [2, h - .5] as [number, number], mount: 'legs' as const, pins: row(h, legs), props: [], controls: [] })

export const ds18b20: PartDef = {
  ...base(6, 9, [['DQ', 'DQ (data)', 'The board asks here, and the sensor answers. Connect it to a digital pin, like 2. More sensors can share the same pin.', 'digital'], VCC, GND]),
  type: 'ds18b20', name: 'One-wire thermometer (DS18B20)', group: 'Sensors', words: ['temperature', 'dallas', 'onewire', 'waterproof', 'hot', 'cold', 'heat', 'ds18b20', 'ky-001'],
  help: 'Measures how warm it is, very exactly. Every one has its own number, so many of them can share one data wire.',
  controls: [{ id: 'temp', name: 'Temperature', kind: 'slider', default: 25, min: -55, max: 125, step: .5, unit: '°C', low: 'Cold', high: 'Hot' }], stateKeys: ['temp', 'broken'],
  draw: () => small(6, 9, NAVY, ['DQ', 'VCC', 'GND'], glow('p-warm', 30, 22, 26, GLOW.red) + [23, 30, 37].map(x => lead(`M${x} 30V40`)).join('') + path('M14 33v-19a7 7 0 0 1 7 -7h18a7 7 0 0 1 7 7v19z', PLASTIC[0], INK) + rect(20, 9.4, 20, 1.6, .8, PLASTIC[1]) + text(30, 25, '18B20', { size: 9.4 }) + scorch(30, 22, .8)),
  live(g, s) { show(g, 'p-warm', share((num(s.temp) + 55) / 180) * .7); showBroken(g, s) },
}
export const bme280: PartDef = {
  ...base(7, 9, [VCC, GND, ...BUS]),
  type: 'bme280', name: 'Weather sensor (BME280)', group: 'Sensors', words: ['pressure', 'barometer', 'bmp280', 'bme280', 'air', 'temperature', 'humidity', 'altitude', 'height', 'i2c'],
  help: 'Measures the pressure of the air, how warm it is and how damp. Its address is 0x76. From the pressure you can tell the height.',
  props: [{ id: 'chip', name: 'Chip', kind: 'choice', default: 'bme280', choices: [{ value: 'bme280', name: 'BME280' }, { value: 'bmp280', name: 'BMP280 (no humidity)' }] }],
  controls: [
    { id: 'temp', name: 'Temperature', kind: 'slider', default: 22, min: -40, max: 85, step: .5, unit: '°C', low: 'Cold', high: 'Hot' },
    { id: 'hum', name: 'Humidity', kind: 'slider', default: 45, min: 0, max: 100, step: 1, unit: '%', low: 'Dry', high: 'Damp' },
    { id: 'hpa', name: 'Air pressure', kind: 'slider', default: 1013, min: 300, max: 1100, step: 1, unit: 'hPa', low: 'High up', high: 'Low down' },
  ],
  stateKeys: ['temp', 'broken'],
  draw: () => small(7, 9, BLUE, ['VCC', 'GND', 'SCL', 'SDA'], mountHole(11, 11, 3) + mountHole(59, 11, 3) + rect(25, 10, 20, 20, 1.8, METAL[0], INK, 1.2) + rect(26.6, 26, 16.8, 2.6, 1, METAL[2]) + circ(40, 15, 1.8, INK) + chipResistor(13, 28) + chipResistor(57, 28) + scorch(35, 20, .8)),
  live: showBroken,
}
export const lightmeter: PartDef = {
  ...base(8, 9, [VCC, GND, ...BUS, ['ADDR', 'ADDR (address)', 'Empty: the sensor answers to 0x23. Connected to VCC: it answers to 0x5C.', 'signal']]),
  type: 'lightmeter', name: 'Light meter (BH1750)', group: 'Sensors', words: ['lux', 'bright', 'dark', 'light', 'bh1750', 'gy-302', 'lamp', 'sun', 'i2c'],
  help: 'Measures the light in lux, as a photographer does. A room in the evening has about 100, and a sunny day more than 50000.',
  controls: [{ id: 'lux', name: 'Light', kind: 'slider', default: 300, min: 1, max: 54_000, step: 1, unit: 'lx', low: 'Dark', high: 'Sunny', log: true }], stateKeys: ['lux', 'broken'],
  draw: () => small(8, 9, BLUE, ['VCC', 'GND', 'SCL', 'SDA', 'ADDR'], mountHole(11, 11, 3) + mountHole(69, 11, 3) + glow('p-sun', 40, 20, 26, GLOW.yellow) + rect(30, 10, 20, 20, 1.8, FROST[0], INK, 1.2) + rect(35, 15, 10, 10, 1, PLASTIC[0], INK, 1) + chipResistor(18, 28) + chipResistor(62, 28) + scorch(40, 20, .8)),
  live(g, s) { show(g, 'p-sun', share(Math.log(Math.max(1, num(s.lux))) / Math.log(54_000)) * .8); showBroken(g, s) },
}
export const currentmeter: PartDef = {
  ...base(9, 10, [VCC, GND, ...BUS, ['VIN-', 'VIN- (current goes out)', 'The current that is measured goes out here. Connect it to the + of the part that you want to measure.', 'passive'], ['VIN+', 'VIN+ (current comes in)', 'The current that is measured comes in here. Connect it to the + of the battery or the board.', 'passive']]),
  type: 'currentmeter', name: 'Current meter (INA219)', group: 'Sensors', words: ['ina219', 'amps', 'ampere', 'milliamps', 'power', 'watt', 'battery', 'solar', 'voltage', 'i2c'],
  help: 'Lets the board measure volts and milliamps. The current goes in at VIN+ and out at VIN-, on its way to a motor or a lamp.',
  stateKeys: ['broken'],
  draw: () => small(9, 10, NAVY, ['VCC', 'GND', 'SCL', 'SDA', 'VIN-', 'VIN+'], mountHole(11, 11, 3) + mountHole(79, 11, 3) + smallChip(20, 14, 18, 14) + rect(48, 12, 22, 14, 1.4, METAL[0], INK, 1.2) + rect(53, 12, 12, 14, 0, PLASTIC[0]) + text(59, 21.6, 'R100', { size: 5 }) + chipResistor(29, 38) + scorch(59, 20, .8)),
  live: showBroken,
}
export const thermistor: PartDef = {
  ...base(6, 9, [['AO', 'AO (how warm)', 'A voltage that falls when it gets warmer: half of the power at 25 °C. ' + MEASURE, 'analog'], VCC, GND]),
  type: 'thermistor', name: 'Heat sensor (thermistor)', group: 'Sensors', words: ['ntc', 'temperature', 'hot', 'cold', 'warm', '10k', 'ky-013', 'analog'],
  help: 'A resistor that gets smaller when it is warm. The small board turns that into a voltage.',
  controls: [{ id: 'temp', name: 'Temperature', kind: 'slider', default: 25, min: -20, max: 110, step: .5, unit: '°C', low: 'Cold', high: 'Hot' }], stateKeys: ['temp', 'broken'],
  draw: () => small(6, 9, RED, ['AO', 'VCC', 'GND'], glow('p-warm', 30, 14, 24, GLOW.yellow) + lead('M26 20V36') + lead('M34 20V36') + circ(30, 14, 8.6, PLASTIC[0], INK) + path('M25 11a6 6 0 0 1 5 -3', null, PLASTIC[1], 2) + chipResistor(47, 34) + scorch(30, 20, .8)),
  live(g, s) { show(g, 'p-warm', share((num(s.temp) + 20) / 130) * .8); showBroken(g, s) },
}
export const magnet: PartDef = {
  ...base(7, 10, [['OUT', 'OUT (magnet or not)', 'LOW while a magnet is near, HIGH when it is away. Connect it to a digital pin.', 'digital'], VCC, GND]),
  type: 'magnet', name: 'Magnet sensor (Hall)', group: 'Sensors', words: ['hall', 'a3144', 'reed', 'magnetic', 'door', 'window', 'speed', 'wheel', 'ky-003'],
  help: 'Notices a magnet that comes near, without touching it. It is used on doors, and to count the turns of a wheel.',
  controls: [{ id: 'near', name: 'Magnet', kind: 'switch', default: false, on: 'Near', off: 'Away' }], stateKeys: ['near', 'on', 'broken'],
  draw: () => small(7, 10, BOARD, ['OUT', 'VCC', 'GND'], [23, 30, 37].map(x => lead(`M${x} 38V48`)).join('') + path('M17 40v-11l4 -4h18l4 4v11z', PLASTIC[0], INK) + rect(22, 28, 16, 1.6, .8, PLASTIC[1]) + lamp('p-on', 52, 40, 9, 5.4, RED[2], '#FF8A75', '#FF4B36') + chipResistor(56, 54) +
    group('p-magnet', rect(2, 3, 28, 15, 1.6, RED[0], INK) + rect(30, 3, 28, 15, 1.6, BLUE[0], INK) + text(16, 14, 'N', { size: 10 }) + text(44, 14, 'S', { size: 10 }), 'opacity=".25"') + scorch(30, 32, .8)),
  live(g, s) { show(g, 'p-magnet', s.near ? 1 : .25); show(g, 'p-on', s.on ? 1 : 0); showBroken(g, s) },
  grab: [{ control: 'near', at: [3, 1.1], r: 1.6 }],
}
export const pulse: PartDef = {
  ...base(6, 9, [['SIG', 'SIG (the heartbeat)', 'A voltage that jumps up with each beat of the heart. ' + MEASURE, 'analog'], VCC, GND]),
  type: 'pulse', name: 'Heartbeat sensor', group: 'Sensors', words: ['heart', 'pulse', 'bpm', 'finger', 'health', 'beat', 'ky-039'],
  help: 'Shines a light on your finger and sees the blood pass. It is a toy for learning, not a tool for a doctor.',
  controls: [{ id: 'finger', name: 'Finger', kind: 'switch', default: true, on: 'On the sensor', off: 'Away' }, { id: 'bpm', name: 'Heart', kind: 'slider', default: 75, min: 40, max: 180, step: 1, unit: 'beats a minute', low: 'Asleep', high: 'Running' }], stateKeys: ['beat', 'finger', 'broken'],
  draw: () => small(6, 9, PLASTIC, ['SIG', 'VCC', 'GND'], circ(30, 22, 17, null, METAL[0], 1.6) + path('M30 35C20 27 16 22 16 17.5A7 7 0 0 1 30 14A7 7 0 0 1 44 17.5C44 22 40 27 30 35z', RED[2], INK, 1.2) + group('p-beat', path('M30 35C20 27 16 22 16 17.5A7 7 0 0 1 30 14A7 7 0 0 1 44 17.5C44 22 40 27 30 35z', '#FF6A57', INK, 1.2), 'opacity="0" pointer-events="none"') + circ(30, 21, 3, GLOW.green, INK, 1) + scorch(30, 22, .8)),
  live(g, s) { show(g, 'p-beat', s.finger ? share(s.beat) : 0); showBroken(g, s) },
}
/** Where the water stands: five bands, the lowest first. The 3D model has them in the same places. */
export const BANDS = [70, 57, 44, 31, 18]
export const water: PartDef = {
  ...base(6, 14, [['SIG', 'SIG (how deep)', 'A voltage that rises as the water covers more of the lines. ' + MEASURE, 'analog'], VCC, GND]),
  type: 'water', name: 'Water level sensor', group: 'Sensors', words: ['tank', 'depth', 'flood', 'leak', 'liquid', 'level', 'wet', 'aquarium'],
  help: 'Hang it in a glass or a tank. The deeper it stands in the water, the higher its voltage gets.',
  controls: [{ id: 'level', name: 'Water', kind: 'slider', default: 0, min: 0, max: 1, step: .01, unit: '', low: 'Dry', high: 'Full' }], stateKeys: ['level', 'broken'],
  draw: () => small(6, 14, RED, ['SIG', 'VCC', 'GND'], path([10, 18, 26, 34, 42, 50].map(x => `M${x} 12V80`).join(''), null, METAL[0], 2.4) + BANDS.map((y, i) => group(`p-w${i}`, rect(3, y, 54, 13, 0, BLUE[1]) + path(`M8 ${y + 6.5}h9M26 ${y + 4}h12M44 ${y + 8}h8`, null, SKY[1], 1.6), 'opacity="0" pointer-events="none"')).join('') + chipResistor(47, 90) + scorch(30, 50, 1)),
  live(g, s) { BANDS.forEach((_, i) => show(g, `p-w${i}`, share(num(s.level) * 5 - i) * .75)); showBroken(g, s) },
}
export const vibration: PartDef = {
  ...base(7, 10, [VCC, GND, ['DO', 'DO (shaking or not)', 'LOW while everything is still. While it shakes, it jumps between HIGH and LOW. Connect it to a digital pin.', 'digital']]),
  type: 'vibration', name: 'Shake sensor', group: 'Sensors', words: ['vibration', 'sw-420', 'knock', 'earthquake', 'alarm', 'movement', 'bump', 'shock'],
  help: 'Notices when something shakes or gets a knock. It is good for an alarm on a bag or a door.',
  controls: [{ id: 'shake', name: 'Shaking', kind: 'press', say: 'Hold to shake' }], stateKeys: ['shake', 'on', 'broken'],
  draw: () => small(7, 10, BOARD, ['VCC', 'GND', 'DO'], rect(15, 12, 40, 16, 7, PLASTIC[0], INK) + rect(20, 14.4, 30, 1.8, .9, PLASTIC[1]) + group('p-shake', path('M9 9c-4 6 -4 16 0 22M4 12c-2.6 5 -2.6 11 0 16M61 9c4 6 4 16 0 22M66 12c2.6 5 2.6 11 0 16', null, YELLOW[0], 2.6), 'opacity="0" pointer-events="none"') + smallChip(16, 40, 16, 9) + lamp('p-on', 52, 38, 9, 5.4, '#7FA08F', '#A8F5C4', '#5BE38F') + scorch(35, 20, .8)),
  live(g, s) { show(g, 'p-shake', s.shake ? 1 : 0); show(g, 'p-on', s.on ? 1 : 0); showBroken(g, s) },
  grab: [{ control: 'shake', at: [3.5, 2], r: 1.8 }],
}
export const force: PartDef = {
  type: 'force', name: 'Force pad (FSR)', group: 'Sensors', words: ['pressure', 'press', 'weight', 'fsr', 'step', 'touch', 'squeeze', 'sit'],
  help: 'A flat pad whose resistance falls when you press it. Use it with a 10 kΩ resistor to GND, and measure between the two.',
  size: [5, 9], anchor: [2, 8.5], mount: 'legs',
  pins: [{ id: '1', name: 'Left leg', help: 'Connect it to 5V, or to 3V3 on an ESP board. Either way round is fine.', at: [2, 8.5], role: 'passive' }, { id: '2', name: 'Right leg', help: 'Connect it to a pin that measures, like A0, and with a 10 kΩ resistor to GND.', at: [3, 8.5], role: 'passive' }],
  props: [], controls: [{ id: 'grams', name: 'Press', kind: 'slider', default: 0, min: 0, max: 1000, step: 10, unit: 'g', low: 'Nothing', high: 'Hard' }], stateKeys: ['grams', 'broken'],
  draw: () => lead('M20 62V85') + lead('M30 62V85') + path('M17 36h16v30h-16z', FROST[0], INK, 1.2) + path('M22 40V66M28 40V66', null, METAL[2], 2) + circ(25, 22, 21, FROST[0], INK) + circ(25, 22, 16.5, PLASTIC[0]) + path('M14 16h22M12 22h26M14 28h22', null, PLASTIC[1], 1.4) + group('p-press', circ(25, 22, 13, YELLOW[0], INK, 1.2), 'opacity="0" pointer-events="none"') + scorch(25, 22, .8),
  live(g, s) { show(g, 'p-press', share(num(s.grams) / 600)); showBroken(g, s) },
}
export const gps: PartDef = {
  ...base(8, 12, [VCC, ['RX', 'RX (orders in)', 'For orders to the module. You can leave it empty.', 'signal'], ['TX', 'TX (place out)', 'Tells the place once a second, with 9600 bits a second. Connect it to the pin where the board listens, such as 4 with SoftwareSerial.', 'digital'], GND]),
  type: 'gps', name: 'GPS receiver (NEO-6M)', group: 'Sensors', words: ['place', 'map', 'location', 'satellite', 'neo-6m', 'position', 'latitude', 'longitude', 'nmea', 'tracker'],
  help: 'Hears satellites, and tells where it is, how fast it moves and what time it is. Indoors it finds nothing, as a real one.',
  controls: [
    { id: 'sky', name: 'The module is', kind: 'switch', default: true, on: 'Outside', off: 'Indoors' },
    { id: 'lat', name: 'North or south', kind: 'slider', default: 28.61, min: -90, max: 90, step: .01, unit: '°', low: 'South', high: 'North' },
    { id: 'lng', name: 'West or east', kind: 'slider', default: 77.21, min: -180, max: 180, step: .01, unit: '°', low: 'West', high: 'East' },
    { id: 'kmh', name: 'Speed', kind: 'slider', default: 0, min: 0, max: 200, step: 1, unit: 'km/h', low: 'Still', high: 'Fast' },
  ],
  stateKeys: ['on', 'broken'],
  draw: () => small(8, 12, BLUE, ['VCC', 'RX', 'TX', 'GND'], rect(17, 9, 46, 46, 2.4, TAN[0], INK) + rect(19, 11, 42, 2, 1, TAN[1]) + rect(25, 17, 30, 30, 1.4, METAL[0], INK, 1.2) + circ(43, 35, 2.4, METAL[2], INK, 1) + lamp('p-on', 64, 62, 9, 5.4, RED[2], '#FF8A75', '#FF4B36') + chipResistor(15, 66) + scorch(40, 32, 1)),
  live(g, s) { show(g, 'p-on', s.on ? 1 : 0); showBroken(g, s) },
}
const side = (y: number, [id, name, help, role]: Leg): PinDef => ({ id, name, help, role, at: [1, y] })
export const loadcell: PartDef = {
  type: 'loadcell', name: 'Scale (load cell and HX711)', group: 'Sensors', words: ['weight', 'weigh', 'kilogram', 'gram', 'hx711', 'load cell', 'balance', 'kitchen'],
  help: 'Weighs up to 5 kilograms. A metal bar bends a tiny bit, and the chip HX711 turns that into a number.',
  size: [26, 13], anchor: [0, 0], mount: 'base',
  pins: [side(4, GND), side(5, ['DT', 'DT (data)', 'The weight comes out here. Connect it to a digital pin, like 3. In Banao each gram counts as 430.', 'digital']), side(6, ['SCK', 'SCK (clock)', 'The board asks for each bit here. Connect it to a digital pin, like 2.', 'signal']), side(7, VCC)],
  props: [], controls: [{ id: 'grams', name: 'On the scale', kind: 'slider', default: 0, min: 0, max: 5000, step: 10, unit: 'g', low: 'Empty', high: 'Heavy' }], stateKeys: ['grams', 'broken'],
  draw: () => cable('M92 45H140', RED[0], 'M92 45H96') + cable('M92 55H140', PLASTIC[0], 'M92 55H96') + cable('M92 65H140', FROST[0], 'M92 65H96') + pcb(18, 22, 78, 66, 4, GREEN) + headerSide(['GND', 'DT', 'SCK', 'VCC'], 10, 22, 40) + smallChip(60, 40, 18, 30) +
    rect(134, 48, 120, 22, 3, METAL[0], INK) + rect(136, 64, 116, 4, 1.6, METAL[2]) + circ(186, 59, 6.4, PLASTIC[0], INK, 1.2) + circ(200, 59, 6.4, PLASTIC[0], INK, 1.2) + circ(196, 59, 50, BREAD[0], INK) + circ(196, 59, 44, null, BREAD[2], 1.6) +
    group('p-weight', circ(196, 59, 25, NAVY[0], INK) + circ(196, 59, 17, NAVY[1]) + text(196, 63.5, 'g', { size: 13, fill: CREAM }), 'transform="translate(196 59) scale(0) translate(-196 -59)"') + scorch(69, 55, .9),
  live(g, s) { set(g, 'p-weight', 'transform', `translate(196 59) scale(${heavy(s).toFixed(2)}) translate(-196 -59)`); showBroken(g, s) },
}
/** How big the weight on the scale is drawn, 0 to 1.5 */
export const heavy = (s: { grams?: unknown }) => { const g = Math.max(0, num(s.grams as number)); return g > 0 ? .5 + Math.cbrt(Math.min(5000, g) / 5000) : 0 }
