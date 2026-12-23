import type { PartDef, PinDef } from './def'
import { BOARD, FROST, GREEN, INK, METAL, NAVY, PLASTIC, SKY, SOCKET_RIM, TAN } from './palette'
import { chipResistor, circ, glow, headerDown, lamp, lead, mountHole, path, pcb, rect, scorch, smallChip, text, trimmer } from './svg'
import { seen, show, showBroken } from './live'

const signalLamp = (x: number, y: number) => lamp('p-on', x, y, 9, 5.4, '#7FA08F', '#A8F5C4', '#5BE38F')

const power = (x: number, y: number, help = 'Power for the sensor. Connect it to 5V, or to 3V3 on an ESP board.'): PinDef => ({ id: 'VCC', name: 'VCC (power)', help, at: [x, y], role: 'power' })
const ground = (x: number, y: number): PinDef => ({ id: 'GND', name: 'GND (ground)', help: 'Connect it to GND on the board.', at: [x, y], role: 'ground' })

export const ldr: PartDef = {
  type: 'ldr', name: 'Light sensor', group: 'Sensors', words: ['ldr', 'photoresistor', 'dark', 'bright', 'sun', 'day', 'night'],
  help: 'Measures how bright it is. AO gives a voltage that falls as it gets brighter, and DO just says dark or bright.',
  size: [5, 12], anchor: [1, 11.5], mount: 'legs',
  pins: [
    power(1, 11.5), ground(2, 11.5),
    { id: 'DO', name: 'DO (dark or bright)', help: 'Digital out: LOW when it is brighter than the level you set, HIGH when it is darker.', at: [3, 11.5], role: 'digital' },
    { id: 'AO', name: 'AO (how bright)', help: 'Analog out: a voltage that gets lower in brighter light. Connect it to A0.', at: [4, 11.5], role: 'analog' },
  ],
  props: [],
  controls: [
    { id: 'light', name: 'Light', kind: 'slider', default: .6, min: 0, max: 1, step: .01, unit: '', low: 'Dark', high: 'Bright' },
    { id: 'level', name: 'DO switches at', kind: 'slider', default: .5, min: 0, max: 1, step: .01, unit: '', low: 'Dark', high: 'Bright' },
  ],
  stateKeys: ['light', 'on', 'broken'],
  draw: () => glow('p-sun', 25, 14, 25, '#FFC53D') + pcb(.75, 14, 48.5, 90, 4, GREEN) + lead('M21 20V28') + lead('M29 20V28') +
    circ(25, 14, 12.6, TAN[0], INK) + path('M13.4 17a12 12 0 0 0 23.2 0a13 13 0 0 1 -23.2 0z', TAN[2]) + path('M17.5 9h13a2.3 2.3 0 0 1 0 4.6h-11a2.3 2.3 0 0 0 0 4.6h13', null, '#A8442F', 1.9) +
    mountHole(9, 38, 3.4) + trimmer(21, 34) + smallChip(8, 60, 18, 11) + signalLamp(33, 57.6) + chipResistor(37.5, 70) + headerDown(['VCC', 'GND', 'DO', 'AO'], 10, 96, 115) + scorch(17, 65, .9),
  live(g, s) { show(g, 'p-sun', seen(s.light) * .8); show(g, 'p-on', s.on ? 1 : 0); showBroken(g, s) },
}

export const ir: PartDef = {
  type: 'ir', name: 'Infrared sensor', group: 'Sensors', words: ['ir', 'obstacle', 'object', 'near', 'invisible light', 'line follower'],
  help: 'Notices when something is close in front of it. It shines light you cannot see and looks for the reflection.',
  size: [6, 13], anchor: [2, 12.5], mount: 'legs',
  pins: [
    power(2, 12.5), ground(3, 12.5),
    { id: 'OUT', name: 'OUT (signal)', help: 'LOW when something is near, HIGH when nothing is there.', at: [4, 12.5], role: 'digital' },
  ],
  props: [], controls: [{ id: 'near', name: 'Object in front', kind: 'switch', default: false, on: 'Something is near', off: 'Nothing there' }],
  stateKeys: ['near', 'on', 'broken'],
  draw: () => [14, 22, 38, 46].map(x => lead(`M${x} 22V34`)).join('') + pcb(.75, 28, 58.5, 86, 4, NAVY) +
    ([[18, FROST], [42, PLASTIC]] as const).map(([x, c]) => path(`M${x - 9} 26v-15a9 9 0 0 1 18 0v15z`, c[0]) + path(`M${x + 4} 26v-16a9 9 0 0 0 -2.6 -7.6a9 9 0 0 1 7.6 8.6v15z`, c[2]) +
      path(`M${x - 9} 26v-15a9 9 0 0 1 18 0v15z`, null, INK) + path(`M${x - 5.4} 19v-7a5.4 5.4 0 0 1 2.4 -4.4`, null, c[1], 2) + rect(x - 10.6, 25, 21.2, 6.4, 1.6, c[0], INK)).join('') +
    mountHole(30, 40, 3.6) + trimmer(8, 50) + smallChip(33, 54, 19, 12) + signalLamp(12, 74.6) + chipResistor(42.5, 77.4) + headerDown(['VCC', 'GND', 'OUT'], 20, 106, 125) + scorch(43, 60, .9),
  live(g, s) { show(g, 'p-on', s.on ? 1 : 0); showBroken(g, s) },
}

/** One of the two round sound openings */
function eye(x: number) {
  let mesh = ''
  for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) if (i * i + j * j <= 10) mesh += `M${x + i * 6 - 1.5} ${39.5 + j * 6}h3v3h-3z`
  return circ(x, 41, 32.5, METAL[0], INK) + path(`M${x - 31} 47a31.4 31.4 0 0 0 62 0a33 33 0 0 1 -62 0z`, METAL[2]) + path(`M${x - 27} 31a29 29 0 0 1 14 -16`, null, METAL[1], 2.6) + circ(x, 41, 23.5, PLASTIC[0], INK) + path(mesh, SOCKET_RIM)
}

export const hcsr04: PartDef = {
  type: 'hcsr04', name: 'Distance sensor (HC-SR04)', group: 'Sensors', words: ['ultrasonic', 'sonar', 'distance', 'far', 'sound', 'hc-sr04', 'radar'],
  help: 'Measures how far away something is, like a bat. It sends a sound too high to hear and times the echo.',
  size: [19, 10], anchor: [8, 9.5], mount: 'legs',
  pins: [
    power(8, 9.5, 'Power for the sensor. Connect it to 5V, or to VIN on an ESP board.'),
    { id: 'TRIG', name: 'TRIG (send)', help: 'A short pulse here tells the sensor to send its sound.', at: [9, 9.5], role: 'digital' },
    { id: 'ECHO', name: 'ECHO (listen)', help: 'Stays HIGH until the echo comes back. A longer time means further away.', at: [10, 9.5], role: 'digital' },
    ground(11, 9.5),
  ],
  props: [], controls: [{ id: 'cm', name: 'Distance to object', kind: 'slider', default: 50, min: 0, max: 400, step: 1, unit: 'cm', low: 'Nothing there', high: '400 cm' }],
  stateKeys: ['cm', 'broken'],
  draw: () => pcb(.75, .75, 188.5, 82, 5, BOARD) + [[8.5, 8.5], [181.5, 8.5], [8.5, 74], [181.5, 74]].map(([x, y]) => mountHole(x, y, 3.2)).join('') + eye(44) + eye(146) +
    rect(82, 8, 26, 12, 6, METAL[0], INK, 1.2) + path('M88 11.4h13', null, METAL[1], 1.8) + text(95, 37, 'Distance', { size: 8 }) + text(95, 46, 'sensor', { size: 8 }) + headerDown(['VCC', 'TRIG', 'ECHO', 'GND'], 80, 76, 95) + scorch(95, 14),
  live: showBroken,
}

export const dht11: PartDef = {
  type: 'dht11', name: 'Temperature and humidity sensor (DHT11)', group: 'Sensors', words: ['temperature', 'humidity', 'weather', 'hot', 'cold', 'thermometer', 'dht11'],
  help: 'Measures how warm the air is, and how much water is in it (humidity). It sends both numbers on one wire.',
  size: [6, 11.5], anchor: [2, 11], mount: 'legs',
  pins: [
    power(2, 11),
    { id: 'DATA', name: 'DATA (signal)', help: 'Sends the temperature and humidity to a digital pin.', at: [3, 11], role: 'digital' },
    ground(4, 11),
  ],
  props: [],
  controls: [
    { id: 'temp', name: 'Temperature', kind: 'slider', default: 25, min: 0, max: 50, step: 1, unit: '°C', low: 'Cold', high: 'Hot' },
    { id: 'hum', name: 'Humidity', kind: 'slider', default: 50, min: 20, max: 90, step: 1, unit: '%', low: 'Dry', high: 'Damp' },
  ],
  stateKeys: ['temp', 'hum', 'broken'],
  draw: () => pcb(.75, .75, 58.5, 98, 4, BOARD) + rect(7, 6, 46, 60, 3.5, SKY[0], INK) + rect(8.4, 60, 43.2, 4.6, 1.6, SKY[2]) + rect(10.5, 8, 39, 1.8, .9, SKY[1]) +
    [0, 1, 2, 3, 4].flatMap(r => [0, 1, 2].map(c => rect(12.4 + c * 12.4, 14 + r * 9, 10.4, 4.6, 1.4, '#30466F'))).join('') + headerDown(['VCC', 'DATA', 'GND'], 20, 92, 110) + scorch(30, 38, 1.2),
  live: showBroken,
}

/** The same board with a finer sensor in a white case */
export const dht22: PartDef = {
  ...dht11, type: 'dht22', name: 'Fine temperature and humidity sensor (DHT22)', words: ['temperature', 'humidity', 'weather', 'hot', 'cold', 'frost', 'thermometer', 'dht22', 'am2302'],
  help: 'Like the DHT11, but it also shows tenths of a degree, and works in frost. Write DHT22 in the code. It has a new number every two seconds.',
  controls: [
    { id: 'temp', name: 'Temperature', kind: 'slider', default: 21.5, min: -40, max: 80, step: .1, unit: '°C', low: 'Icy cold', high: 'Very hot' },
    { id: 'hum', name: 'Humidity', kind: 'slider', default: 50, min: 0, max: 100, step: .1, unit: '%', low: 'Dry', high: 'Wet' },
  ],
  draw: () => pcb(.75, .75, 58.5, 98, 4, BOARD) + rect(5, 4, 50, 62, 3.5, FROST[0], INK) + rect(6.4, 60, 47.2, 4.6, 1.6, FROST[2]) +
    [0, 1, 2, 3, 4, 5].flatMap(r => [0, 1, 2, 3].map(c => rect(10 + c * 10.6, 9 + r * 8.4, 8.2, 4.2, 1.4, '#4A5168'))).join('') + headerDown(['VCC', 'DATA', 'GND'], 20, 92, 110) + scorch(30, 38, 1.2),
}
