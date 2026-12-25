import type { PartDef, PartState, PinDef } from './def'
import { BREAD, CREAM, INK, METAL, NAVY, PLASTIC, RED, WIRE, YELLOW } from './palette'
import { cable, circ, group, headerDown, lead, path, pcb, rect, scorch, smallChip } from './svg'
import { calm, num, seen, set, show, showBroken } from './live'

/** Middle of the servo's shaft and of the motor's shaft, in drawing units */
export const SERVO_SHAFT = [136, 50], MOTOR_SHAFT = [60, 54]
/** The servo arm points up at 90 degrees, right at 0 and left at 180, like the real one seen from above */
export const armTurn = (angle: number) => 90 - Math.min(180, Math.max(0, angle))

export const buzzer: PartDef = {
  type: 'buzzer', name: 'Buzzer', group: 'Sound and movement', words: ['sound', 'speaker', 'beep', 'music', 'tone', 'noise', 'piezo'],
  help: 'Makes beeps and simple tunes. The tone command chooses how high or low the sound is. One kind beeps by itself.',
  size: [5, 7], anchor: [1, 6.5], mount: 'legs',
  pins: [
    { id: '+', name: '+ leg', help: 'Connect it to a digital pin that plays the sound.', at: [1, 6.5], role: 'passive' },
    { id: '-', name: '- leg', help: 'Connect it to GND.', at: [4, 6.5], role: 'passive' },
  ],
  props: [{ id: 'kind', name: 'Kind', kind: 'choice', default: 'passive', choices: [{ value: 'passive', name: 'Plays notes' }, { value: 'active', name: 'Beeps by itself' }] }],
  controls: [], stateKeys: ['hz', 'loud', 'broken'],
  draw: () => lead('M14 40L10 48V65') + lead('M36 40L40 48V65') + circ(25, 25, 23.5, PLASTIC[0], INK) + path('M3.4 30a22.2 22.2 0 0 0 43.2 0a24 24 0 0 1 -43.2 0z', PLASTIC[2]) +
    circ(25, 25, 17, null, PLASTIC[1], 1.6) + circ(25, 25, 5.4, METAL[2], INK, 1.2) + circ(25, 25, 2.6, INK) + path('M7.6 17a19.4 19.4 0 0 1 9 -9.4', null, PLASTIC[1], 2) +
    path('M10.4 33.5h7M13.9 30v7', null, CREAM, 1.8) + path('M32.8 33.5h6', null, CREAM, 1.8) +
    group('p-sound', path('M50.5 12a29 29 0 0 1 0 26M56.5 8a37 37 0 0 1 0 34M-.5 12a29 29 0 0 0 0 26M-6.5 8a37 37 0 0 0 0 34', null, YELLOW[2], 2.6), 'opacity="0" pointer-events="none"') + scorch(25, 19, .8),
  live(g, s) { show(g, 'p-sound', num(s.hz) > 0 ? seen(s.loud ?? 1) : 0); showBroken(g, s) },
}

const speakerPin = (i: number, id: string, name: string, help: string, role: PinDef['role']): PinDef => ({ id, name, help, at: [1 + i, 13], role })
export const speaker: PartDef = {
  type: 'speaker', name: 'Speaker (MAX98357A)', group: 'Sound and movement', words: ['i2s', 'audio', 'music', 'sound', 'voice', 'wav', 'mp3', 'radio', 'amplifier', 'max98357'],
  help: 'A speaker with a small amplifier. An ESP32 sends it real sound, as numbers, over three wires (I2S).',
  size: [8, 13.5], anchor: [1, 13], mount: 'legs',
  pins: [
    speakerPin(0, 'LRC', 'LRC (left or right)', 'Connect it to the pin that the code calls LRC, LRCLK or WS.', 'digital'), speakerPin(1, 'BCLK', 'BCLK (bit clock)', 'Connect it to the pin that the code calls BCLK or SCK.', 'digital'),
    speakerPin(2, 'DIN', 'DIN (sound data)', 'Connect it to the pin that the code calls DOUT or SD.', 'digital'), speakerPin(3, 'GAIN', 'GAIN (how loud)', 'Leave it free. On a real one it changes how loud the sound is.', 'passive'),
    speakerPin(4, 'SD', 'SD (off switch)', 'Leave it free. Connected to GND, it switches the sound off.', 'passive'), speakerPin(5, 'GND', 'GND (ground)', 'Connect it to GND on the board.', 'ground'), speakerPin(6, 'VIN', 'VIN (power)', 'Power for the speaker. Connect it to 5V, or to VIN on an ESP board.', 'power'),
  ],
  props: [], controls: [], stateKeys: ['loud', 'broken'],
  draw: () => path('M62 60C66 74 64 80 60 88', null, RED[0], 2.6) + path('M54 64C57 76 55 82 50 88', null, PLASTIC[0], 2.6) + circ(40, 36, 33, PLASTIC[0], INK) + circ(40, 36, 28, PLASTIC[1], INK, 1.2) + circ(40, 36, 21, null, PLASTIC[0], 1.6) + circ(40, 36, 10, METAL[2], INK, 1.2) +
    pcb(.75, 84, 78.5, 42, 4, NAVY) + smallChip(30, 89, 16, 12) + headerDown(['LRC', 'BCLK', 'DIN', 'GAIN', 'SD', 'GND', 'VIN'], 10, 116, 130) +
    group('p-sound', path('M75 18a40 40 0 0 1 0 36M82 12a50 50 0 0 1 0 48M5 18a40 40 0 0 0 0 36M-2 12a50 50 0 0 0 0 48', null, YELLOW[2], 2.8), 'opacity="0" pointer-events="none"') + scorch(38, 96, .8),
  live(g, s) { show(g, 'p-sound', seen(s.loud ?? 0)); showBroken(g, s) },
}

export const servo: PartDef = {
  type: 'servo', name: 'Servo motor', group: 'Sound and movement', words: ['motor', 'arm', 'turn', 'angle', 'move', 'robot'],
  help: 'A motor that turns its arm to the exact angle you ask for, from 0 to 180 degrees.',
  size: [18, 10], anchor: [0, 0], mount: 'base',
  pins: [
    { id: 'GND', name: 'Brown wire (GND)', help: 'Connect it to GND.', at: [1, 4], role: 'ground' },
    { id: 'V+', name: 'Red wire (power)', help: 'Connect it to 5V, or to VIN on an ESP board.', at: [1, 5], role: 'power' },
    { id: 'SIG', name: 'Orange wire (signal)', help: 'Tells the servo which angle to turn to. Connect it to a digital pin like 9.', at: [1, 6], role: 'signal' },
  ],
  props: [], controls: [], stateKeys: ['angle', 'broken'],
  draw: () => ([[40, WIRE.brown, 45], [50, WIRE.red, 50], [60, WIRE.orange, 55]] as const).map(([y, c, z]) => cable(`M28 ${y}H38C46 ${y} 46 ${z} 54 ${z}H66`, c, `M18 ${y}H10`)).join('') +
    rect(14, 34, 17, 32, 2, PLASTIC[0], INK) + rect(15.4, 61.4, 14.2, 3.2, 1, PLASTIC[2]) + [40, 50, 60].map(y => rect(19, y - 2.4, 8, 4.8, 1, PLASTIC[1])).join('') +
    rect(55, 32, 124, 36, 4, NAVY[2], INK) + circ(62.5, 50, 3, BREAD[1], INK, 1.1) + circ(171.5, 50, 3, BREAD[1], INK, 1.1) +
    rect(70, 25, 94, 50, 4, NAVY[0], INK) + rect(71.5, 68.6, 91, 5, 2, NAVY[2]) + rect(75, 27.2, 84, 1.9, .95, NAVY[1]) + circ(136, 50, 20, NAVY[1], INK, 1.2) + circ(106, 50, 8.5, NAVY[1], INK, 1.2) +
    group('p-horn', path('M127 50a9 9 0 0 0 18 0L140.6 10.4a4.6 4.6 0 0 0 -9.2 0z', CREAM, INK) +
      path('M140 50v-6L137.6 9.4a3 3 0 0 0 -1.4 -2.4a4 4 0 0 1 3.4 3.6L143.6 50a7.6 7.6 0 0 1 -8 7.6a8 8 0 0 0 4.4 -7.6z', BREAD[2]) +
      [13, 20.5, 28].map(y => circ(136, y, 1.5, INK)).join('') + circ(136, 50, 5, METAL[0], INK, 1.2) + path('M133.4 50h5.2M136 47.4v5.2', null, INK, 1.2)) + scorch(92, 50, 1.2),
  live(g, s) { set(g, 'p-horn', 'transform', `rotate(${Math.round(armTurn(num(s.angle, 90)) * 10) / 10} ${SERVO_SHAFT.join(' ')})`); showBroken(g, s) },
}

const BLADE = 'M60 54C52 44 48 26 55 11C57 7 63 6 66 9C74 18 70 38 60 54z', BLADE_SHADE = 'M60 54C70 38 74 18 66 9C69 22 66 38 60 54z'
const blades = [0, 120, 240].map(d => `<g transform="rotate(${d} 60 54)">${path(BLADE, YELLOW[0], INK)}${path(BLADE_SHADE, YELLOW[2])}</g>`).join('')
function spin(g: SVGGElement, s: PartState) {
  const rpm = Math.abs(num(s.rpm)), still = calm(), blur = Math.min(1, still ? rpm / 60 : Math.max(0, rpm - 200) / 1300)
  set(g, 'p-fan', 'transform', `rotate(${still ? 0 : Math.round(num(s.angle)) % 360} ${MOTOR_SHAFT.join(' ')})`)
  show(g, 'p-fan', still ? 1 : 1 - blur * .75); show(g, 'p-blur', blur * (still ? .5 : 1)); showBroken(g, s)
}

export const motor: PartDef = {
  type: 'motor', name: 'DC motor', group: 'Sound and movement', words: ['spin', 'fan', 'wheel', 'turn', 'propeller', 'rotate'],
  help: 'Spins when electricity goes through it. Swap its two wires to spin it the other way. A board pin is too weak to run it.',
  size: [12, 14], anchor: [0, 0], mount: 'base',
  pins: [
    { id: '+', name: 'Red wire (+)', help: 'Connect it to the + side of the power.', at: [4, 13], role: 'passive' },
    { id: '-', name: 'Black wire (-)', help: 'Connect it to the - side of the power, often through a transistor.', at: [8, 13], role: 'passive' },
  ],
  props: [], controls: [], stateKeys: ['rpm', 'angle', 'broken'],
  draw: () => cable('M47 94V112C47 116 40 114 40 119V121', WIRE.red, 'M40 120V130') + cable('M73 94V112C73 116 80 114 80 119V121', WIRE.black, 'M80 120V130') +
    path('M36 22.5a40 40 0 0 1 48 0v63a40 40 0 0 1 -48 0z', METAL[2], INK) + path('M36 22.5a40 40 0 0 1 48 0v55a40 40 0 0 1 -48 0z', METAL[0]) + path('M36 22.5a40 40 0 0 1 48 0v63a40 40 0 0 1 -48 0z', null, INK) +
    rect(41, 90, 38, 9, 2.5, PLASTIC[0], INK) + rect(43, 91.6, 34, 1.6, .8, PLASTIC[1]) + circ(60, 54, 17, METAL[1], INK, 1.2) + [[43.5, 30], [76.5, 78]].map(([x, y]) => circ(x, y, 2.6, PLASTIC[0], INK, 1)).join('') +
    group('p-blur', `<circle cx="60" cy="54" r="47" fill="${YELLOW[0]}" fill-opacity=".6" stroke="${YELLOW[2]}" stroke-width="1.5"/>` + [40, 31, 22].map((r, i) => `<g transform="rotate(${i * 40} 60 54)">${path(`M${60 - r} 54a${r} ${r} 0 0 1 ${r} ${-r}M${60 + r} 54a${r} ${r} 0 0 1 ${-r} ${r}`, null, CREAM, 3)}</g>`).join(''), 'opacity="0" pointer-events="none"') +
    group('p-fan', blades) + circ(60, 54, 7, YELLOW[2], INK) + circ(60, 54, 2.6, METAL[0], INK, 1) + scorch(60, 82, 1.1),
  live: spin,
}
