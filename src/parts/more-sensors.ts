import type { PartDef, PinDef } from './def'
import { BLUE, CERAMIC, COPPER, FROST, GLOW, GREEN, INK, METAL, NAVY, PLASTIC, SKY, YELLOW } from './palette'
import { chipResistor, circ, glow, group, headerDown, lamp, lead, mountHole, path, pcb, rect, scorch, smallChip, text, trimmer } from './svg'
import { num, show, showBroken } from './live'

const ground = (x: number, y: number): PinDef => ({ id: 'GND', name: 'GND (ground)', help: 'Connect it to GND on the board.', at: [x, y], role: 'ground' })
const power = (x: number, y: number, help: string): PinDef => ({ id: 'VCC', name: 'VCC (power)', help, at: [x, y], role: 'power' })
const FIVE = 'It needs 5 volts: connect it to 5V, or to VIN on an ESP board.'
const share = (v: unknown) => Math.min(1, Math.max(0, num(v as number)))

export const pir: PartDef = {
  type: 'pir', name: 'Motion sensor', group: 'Sensors', words: ['pir', 'movement', 'person', 'alarm', 'burglar', 'body heat', 'hc-sr501'],
  help: 'Notices when a person or an animal moves in front of it, by their warmth. OUT then stays HIGH for a few seconds.',
  size: [10, 12.5], anchor: [4, 12], mount: 'legs',
  pins: [
    power(4, 12, FIVE),
    { id: 'OUT', name: 'OUT (signal)', help: 'HIGH while it notices movement, LOW when all is still. It gives 3.3 volts, so every board can read it.', at: [5, 12], role: 'digital' },
    ground(6, 12),
  ],
  props: [], controls: [{ id: 'move', name: 'Movement', kind: 'switch', default: false, on: 'Someone moves', off: 'Nobody moves' }],
  stateKeys: ['move', 'on', 'broken'],
  draw: () => pcb(.75, .75, 98.5, 106, 5, GREEN) + [[8, 97], [92, 97]].map(([x, y]) => mountHole(x, y, 3.2)).join('') + chipResistor(16, 82) + chipResistor(84, 82) +
    rect(15, 4, 70, 70, 6, FROST[2], INK) + circ(50, 39, 33.5, FROST[0], INK) + path('M17.6 45a33 33 0 0 0 64.8 0a35 35 0 0 1 -64.8 0z', FROST[2]) +
    // The lens is made of many small ones
    circ(50, 39, 12, null, FROST[2], 1.4) + circ(50, 39, 23, null, FROST[2], 1.4) + path([0, 60, 120, 180, 240, 300].map(d => { const a = d * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return `M${(50 + 12 * c).toFixed(1)} ${(39 + 12 * s).toFixed(1)}L${(50 + 32 * c).toFixed(1)} ${(39 + 32 * s).toFixed(1)}` }).join(''), null, FROST[2], 1.4) + path('M27 28a26 26 0 0 1 13 -12', null, FROST[1], 3) +
    headerDown(['VCC', 'OUT', 'GND'], 40, 99, 120) + group('p-move', path('M5 22a50 50 0 0 0 0 34M-3 15a62 62 0 0 0 0 48M95 22a50 50 0 0 1 0 34M103 15a62 62 0 0 1 0 48', null, YELLOW[2], 3), 'opacity="0" pointer-events="none"') + scorch(50, 86, .9),
  live(g, s) { show(g, 'p-move', s.move ? 1 : 0); showBroken(g, s) },
}

const drop = (x: number, y: number) => `M${x} ${y}c2.6 3.6 3.4 4.8 3.4 6.4a3.4 3.4 0 0 1 -6.8 0c0 -1.6 .8 -2.8 3.4 -6.4z`
const DROPS = drop(8, 34) + drop(52, 28) + drop(8.5, 56) + drop(51, 48) + drop(12, 14) + drop(48, 66)
export const soil: PartDef = {
  type: 'soil', name: 'Soil moisture sensor', group: 'Sensors', words: ['moisture', 'plant', 'water', 'garden', 'earth', 'wet', 'dry', 'watering'],
  help: 'Measures how wet the earth in a flower pot is. AO gives a voltage that falls as the soil gets wetter.',
  size: [6, 15], anchor: [2, 14.5], mount: 'legs',
  pins: [
    ground(2, 14.5), power(3, 14.5, 'Power for the sensor. Connect it to 5V, or to 3V3 on an ESP board.'),
    { id: 'AO', name: 'AO (how wet)', help: 'Analog out: a voltage that gets lower in wetter soil. Connect it to a pin that measures, like A0.', at: [4, 14.5], role: 'analog' },
  ],
  props: [], controls: [{ id: 'wet', name: 'Soil', kind: 'slider', default: .4, min: 0, max: 1, step: .01, unit: '', low: 'Dry', high: 'Wet' }],
  stateKeys: ['wet', 'broken'],
  draw: () => { const earth = 'M2 24C0 13 9 9 16 11C22 5 38 5 44 11C52 9 60 14 58 24V62C61 73 52 79 45 76C38 82 21 82 15 76C7 79 -1 73 2 62Z'
    return path(earth, COPPER[2], INK) + path('M9 30h4M47 24h4M8 52h3M49 60h4M10 68h4M46 42h3', null, COPPER[0], 2.4) + group('p-dark', path(earth, INK), 'opacity="0"') + group('p-wet', path(DROPS, BLUE[0], SKY[1], 1), 'opacity="0"') +
      path('M16 40a14 22 0 0 1 28 0V128a3 3 0 0 1 -3 3h-22a3 3 0 0 1 -3 -3z', PLASTIC[0], INK) + path('M20 42a10 16 0 0 1 20 0V74h-20z', PLASTIC[1]) + path('M16 82h28', null, METAL[1], 1.6) +
      smallChip(21, 90, 18, 10) + headerDown(['GND', 'VCC', 'AO'], 20, 126, 145) + scorch(30, 60, .9) },
  live(g, s) { show(g, 'p-wet', share(s.wet)); show(g, 'p-dark', share(s.wet) * .4); showBroken(g, s) },
}

export const gas: PartDef = {
  type: 'gas', name: 'Gas sensor', group: 'Sensors', words: ['smoke', 'mq-2', 'mq2', 'air', 'leak', 'alarm', 'fire', 'smell'],
  help: 'Notices smoke and cooking gas in the air. AO gives a voltage that rises with more gas. A real one gets warm, and needs a minute first.',
  size: [7, 13.5], anchor: [2, 13], mount: 'legs',
  pins: [
    power(2, 13, FIVE), ground(3, 13),
    { id: 'DO', name: 'DO (gas or not)', help: 'Digital out: LOW when there is more gas than the level you set, HIGH when the air is cleaner.', at: [4, 13], role: 'digital' },
    { id: 'AO', name: 'AO (how much gas)', help: 'Analog out: a voltage from 0 to 5 volts that rises with more gas. An ESP board needs two resistors here.', at: [5, 13], role: 'analog' },
  ],
  props: [],
  controls: [
    { id: 'gas', name: 'Air', kind: 'slider', default: .1, min: 0, max: 1, step: .01, unit: '', low: 'Clean air', high: 'Lots of gas' },
    { id: 'level', name: 'DO switches at', kind: 'slider', default: .5, min: 0, max: 1, step: .01, unit: '', low: 'Little gas', high: 'Lots of gas' },
  ],
  stateKeys: ['gas', 'on', 'broken'],
  draw: () => pcb(.75, 10, 68.5, 109, 4, NAVY) + circ(35, 33, 29, CERAMIC[0], INK) + path('M7 38a28.4 28.4 0 0 0 56 0a30 30 0 0 1 -56 0z', CERAMIC[2]) + circ(35, 33, 22, METAL[0], INK, 1.2) +
    path(Array.from({ length: 7 }, (_, i) => { const d = (i - 3) * 6, h = Math.sqrt(20 * 20 - d * d); return `M${35 + d} ${(33 - h).toFixed(1)}v${(2 * h).toFixed(1)}M${(35 - h).toFixed(1)} ${33 + d}h${(2 * h).toFixed(1)}` }).join(''), null, METAL[2], 1.5) +
    group('p-gas', path('M12 20C4 12 14 2 22 8C26 -4 44 -4 47 7C57 1 67 11 59 20C68 27 58 38 50 33C44 42 27 42 22 34C12 38 3 28 12 20Z', FROST[2]) + path('M22 17c4 -6 11 -6 15 0M36 26c4 -5 10 -5 13 0', null, FROST[1], 2.4), 'opacity="0" pointer-events="none"') +
    trimmer(9, 66) + lamp('p-on', 38, 72, 9, 5.4, '#7FA08F', '#A8F5C4', '#5BE38F') + chipResistor(56, 74.7) + headerDown(['VCC', 'GND', 'DO', 'AO'], 20, 111, 130) + scorch(35, 60, .9),
  live(g, s) { show(g, 'p-gas', share(s.gas) * .85); show(g, 'p-on', s.on ? 1 : 0); showBroken(g, s) },
}

export const lm35: PartDef = {
  type: 'lm35', name: 'Temperature sensor (LM35)', group: 'Sensors', words: ['thermometer', 'heat', 'hot', 'cold', 'warm', 'degrees', 'analog'],
  help: 'Measures how warm it is. Its middle leg gives 0.01 volts for each degree, so 25 °C is 0.25 volts.',
  size: [4, 6], anchor: [1, 5.5], mount: 'legs',
  pins: [
    power(1, 5.5, 'It needs 4 volts or more: connect it to 5V, or to VIN on an ESP board.'),
    { id: 'OUT', name: 'Middle leg (signal)', help: 'Its voltage rises by 0.01 volts for each degree. Connect it to a pin that measures, like A0.', at: [2, 5.5], role: 'analog' },
    { id: 'GND', name: 'GND leg', help: 'Connect it to GND on the board.', at: [3, 5.5], role: 'ground' },
  ],
  props: [], controls: [{ id: 'temp', name: 'Temperature', kind: 'slider', default: 25, min: 0, max: 100, step: .5, unit: '°C', low: 'Cold', high: 'Hot' }],
  stateKeys: ['temp', 'broken'],
  draw: () => glow('p-warm', 20, 20, 30, GLOW.red) + [10, 20, 30].map(x => lead(`M${x} 34V55`)).join('') + path('M3 37v-26a8 8 0 0 1 8 -8h18a8 8 0 0 1 8 8v26z', PLASTIC[0], INK) + path('M6.5 12v-1.2a4.5 4.5 0 0 1 4.5 -4.5h18a4.5 4.5 0 0 1 4.5 4.5v1.2z', PLASTIC[1]) + rect(3.7, 33, 32.6, 3.3, 0, PLASTIC[2]) +
    text(20, 21.8, 'LM35', { size: 10, weight: 700 }) + text(10, 31, '+', { size: 9 }) + text(20, 31, 'OUT', { size: 7.5 }) + text(30, 31, '-', { size: 9 }) + scorch(32, 7, .7),
  live(g, s) { show(g, 'p-warm', share(num(s.temp) / 100) * .7); showBroken(g, s) },
}
