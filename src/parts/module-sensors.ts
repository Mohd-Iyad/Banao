// Small sensor boards: touch, sound, flame and rain
import type { PartDef, PartState, PinDef } from './def'
import { BLUE, BOARD, CREAM, GREEN, INK, METAL, NAVY, PLASTIC, RED, SKY, YELLOW } from './palette'
import { chipResistor, circ, group, headerDown, lamp, lead, path, pcb, rect, scorch, smallChip, trimmer } from './svg'
import { num, show, showBroken } from './live'

const HELP = 'Power for the sensor. Connect it to 5V, or to 3V3 on an ESP board.'
const ground = (x: number, y: number): PinDef => ({ id: 'GND', name: 'GND (ground)', help: 'Connect it to GND on the board.', at: [x, y], role: 'ground' })
const power = (x: number, y: number): PinDef => ({ id: 'VCC', name: 'VCC (power)', help: HELP, at: [x, y], role: 'power' })
const share = (v: PartState[string] | undefined) => Math.min(1, Math.max(0, num(v)))
const light = (x: number, y: number) => lamp('p-on', x, y, 9, 5.4, '#7FA08F', '#A8F5C4', '#5BE38F')
const level = (low: string, high: string) => ({ id: 'level', name: 'DO switches at', kind: 'slider' as const, default: .5, min: 0, max: 1, step: .01, unit: '', low, high })
/** The four pins that these boards share */
const four = (y: number, doName: string, doHelp: string, aoName: string, aoHelp: string): PinDef[] => [power(2, y), ground(3, y), { id: 'DO', name: `DO (${doName})`, help: doHelp, at: [4, y], role: 'digital' }, { id: 'AO', name: `AO (${aoName})`, help: aoHelp, at: [5, y], role: 'analog' }]
const NAMES = ['VCC', 'GND', 'DO', 'AO']

export const touch: PartDef = {
  type: 'touch', name: 'Touch sensor', group: 'Sensors', words: ['ttp223', 'finger', 'tap', 'capacitive', 'button', 'press'],
  help: 'Notices your finger without a button that moves. SIG is HIGH while you touch the round field.',
  size: [6, 9], anchor: [2, 8.5], mount: 'legs',
  pins: [ground(2, 8.5), { id: 'SIG', name: 'SIG (touched or not)', help: 'HIGH while a finger is on it, LOW when not. On a real one it can say I/O.', at: [3, 8.5], role: 'digital' }, power(4, 8.5)],
  props: [], controls: [{ id: 'touch', name: 'Finger', kind: 'press', say: 'Hold to touch' }], stateKeys: ['touch', 'on', 'broken'],
  draw: () => pcb(.75, .75, 58.5, 74, 4, RED) + circ(28, 25, 18.5, null, CREAM, 1.6) + circ(28, 25, 14.5, RED[1], RED[2], 1.2) + circ(28, 25, 8, null, CREAM, 1.8) +
    group('p-touch', circ(28, 25, 16.4, YELLOW[0], INK, 1.4) + circ(28, 25, 8, null, YELLOW[2], 2), 'opacity="0" pointer-events="none"') + light(46.5, 4.6) + headerDown(['GND', 'SIG', 'VCC'], 20, 67, 85) + scorch(28, 26, .9),
  live(g, s) { show(g, 'p-touch', s.touch ? 1 : 0); show(g, 'p-on', s.on ? 1 : 0); showBroken(g, s) },
  grab: [{ control: 'touch', at: [2.8, 2.5], r: 1.9 }],
}

const wave = (r: number) => `M${35 - r * .8} ${(18 - r * .6).toFixed(1)}A${r} ${r} 0 0 0 ${35 - r * .8} ${(18 + r * .6).toFixed(1)}M${35 + r * .8} ${(18 - r * .6).toFixed(1)}A${r} ${r} 0 0 1 ${35 + r * .8} ${(18 + r * .6).toFixed(1)}`
export const sound: PartDef = {
  type: 'sound', name: 'Sound sensor', group: 'Sensors', words: ['microphone', 'mic', 'clap', 'noise', 'loud', 'ky-037', 'ky-038', 'listen'],
  help: 'A small microphone. AO swings up and down with the sound, and DO just says loud or quiet.',
  size: [7, 13.5], anchor: [2, 13], mount: 'legs',
  pins: four(13, 'loud or quiet', 'Digital out: LOW while it is louder than the level you set, HIGH when it is quieter.', 'the sound itself', 'Analog out: half the voltage when it is quiet. Sound makes it swing up and down, more when it is louder.'),
  props: [],
  controls: [
    { id: 'loud', name: 'Noise', kind: 'slider', default: 0, min: 0, max: 1, step: .01, unit: '', low: 'Quiet', high: 'Very loud' }, level('Little noise', 'Loud noise'),
    { id: 'clap', name: 'Clap', kind: 'press', say: 'Clap' },
  ],
  stateKeys: ['loud', 'clap', 'on', 'broken'],
  draw: () => pcb(.75, 28, 68.5, 91, 4, BOARD) + lead('M29 34V41') + lead('M41 34V41') + circ(35, 18, 17, METAL[0], INK) + path('M18.6 22a16.6 16.6 0 0 0 32.8 0a18 18 0 0 1 -32.8 0z', METAL[2]) + circ(35, 18, 11.5, PLASTIC[0], INK, 1.2) + path('M30 14h10M28.4 18h13.2M30 22h10', null, PLASTIC[1], 1.8) +
    group('p-loud', path(wave(21) + wave(27), null, YELLOW[2], 3), 'opacity="0" pointer-events="none"') + trimmer(9, 48) + smallChip(33, 48, 26, 14) + chipResistor(18, 78) + light(44, 72) + headerDown(NAMES, 20, 111, 130) + scorch(45, 56, .9),
  live(g, s) { show(g, 'p-loud', s.clap ? 1 : share(s.loud)); show(g, 'p-on', s.on ? 1 : 0); showBroken(g, s) },
  grab: [{ control: 'clap', at: [3.5, 1.8], r: 1.75 }],
}

const FLAME = 'M35 -1C38 7 48 11 46 22C45 29 40 32 35 32C30 32 25 29 24 22C23 15 28 13 28 7C31 9 33 5 35 -1Z', CORE = 'M35 13C37 17 41 19 40 25C39 29 37 30 35 30C33 30 31 29 30 25C29.4 20 34 18 35 13Z'
export const flame: PartDef = {
  type: 'flame', name: 'Flame sensor', group: 'Sensors', words: ['fire', 'candle', 'burn', 'alarm', 'infrared', 'ky-026', 'heat'],
  help: 'Sees the light of a fire that our eyes cannot see. AO gives a voltage that falls as the flame comes nearer.',
  size: [7, 13.5], anchor: [2, 13], mount: 'legs',
  pins: four(13, 'fire or not', 'Digital out: LOW when it sees more fire than the level you set, HIGH when it does not.', 'how much fire', 'Analog out: a voltage that gets lower when a flame is near. Connect it to a pin that measures, like A0.'),
  props: [], controls: [{ id: 'fire', name: 'Flame', kind: 'slider', default: 0, min: 0, max: 1, step: .01, unit: '', low: 'No fire', high: 'Very near' }, level('Little fire', 'Much fire')], stateKeys: ['fire', 'on', 'broken'],
  draw: () => lead('M30 32V42') + lead('M40 32V42') + pcb(.75, 36, 68.5, 83, 4, NAVY) + path('M25 33v-13a10 10 0 0 1 20 0v13z', PLASTIC[0], INK) + path('M29 25v-5a6 6 0 0 1 3 -5', null, PLASTIC[1], 2) + rect(23, 31, 24, 6, 1.6, PLASTIC[0], INK) +
    group('p-fire', path(FLAME, '#F08A24', INK, 1.4) + path(CORE, YELLOW[0]), 'opacity="0" pointer-events="none"') + trimmer(9, 50) + smallChip(33, 50, 26, 14) + chipResistor(18, 79) + light(44, 73) + headerDown(NAMES, 20, 111, 130) + scorch(45, 57, .9),
  live(g, s) { show(g, 'p-fire', share(s.fire)); show(g, 'p-on', s.on ? 1 : 0); showBroken(g, s) },
}

const drop = (x: number, y: number) => `M${x} ${y}c3.4 4.8 4.6 6.4 4.6 8.6a4.6 4.6 0 0 1 -9.2 0c0 -2.2 1.2 -3.8 4.6 -8.6z`
/** Where the drops lie on the plate. The 3D model has them in the same places. */
export const DROPS = [[14, 12], [38, 20], [56, 10], [22, 40], [52, 44], [36, 62], [12, 66], [58, 72]]
export const rain: PartDef = {
  type: 'rain', name: 'Rain sensor', group: 'Sensors', words: ['water', 'drops', 'wet', 'weather', 'umbrella', 'leak', 'yl-83', 'mh-rd'],
  help: 'Water on its plate lets electricity pass between the lines. AO gives a voltage that falls as the plate gets wetter.',
  size: [7, 19], anchor: [2, 18.5], mount: 'legs',
  pins: four(18.5, 'wet or dry', 'Digital out: LOW when the plate is wetter than the level you set, HIGH when it is drier.', 'how wet', 'Analog out: a voltage that gets lower when more water is on the plate. Connect it to a pin that measures, like A0.'),
  props: [], controls: [{ id: 'wet', name: 'Rain', kind: 'slider', default: 0, min: 0, max: 1, step: .01, unit: '', low: 'Dry', high: 'Very wet' }, level('A little wet', 'Very wet')], stateKeys: ['wet', 'on', 'broken'],
  draw: () => lead('M30 90V110') + lead('M40 90V110') + pcb(.75, .75, 68.5, 94, 4, GREEN) + path('M6 86H64M10 86V14M22 86V14M34 86V14M46 86V14M58 86V14M10 8H64M16 8V80M28 8V80M40 8V80M52 8V80M64 8V80', null, METAL[0], 2.4) +
    group('p-wet', path(DROPS.map(([x, y]) => drop(x, y)).join(''), BLUE[0], SKY[1], 1.2), 'opacity="0" pointer-events="none"') + pcb(.75, 104, 68.5, 70, 4, BOARD) + trimmer(9, 112) + smallChip(33, 112, 26, 12) + light(44, 131) + chipResistor(18, 138) + headerDown(NAMES, 20, 166, 185) + scorch(45, 118, .9),
  live(g, s) { show(g, 'p-wet', share(s.wet)); show(g, 'p-on', s.on ? 1 : 0); showBroken(g, s) },
}
