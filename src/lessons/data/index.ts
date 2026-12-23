import type { Lesson } from '../types'
import { firstLight } from './01-first-light'
import { pushButton } from './02-push-button'
import { turnAKnob } from './03-turn-a-knob'
import { nightLight } from './04-night-light'
import { mixColours } from './05-mix-colours'
import { temperature } from './06-temperature'
import { distanceAlarm } from './07-distance-alarm'
import { moveAServo } from './08-move-a-servo'
import { roomMonitor } from './09-room-monitor'
import { twoThings } from './10-two-things'
import { motorSwitch } from './11-motor-switch'
import { flybackDiode } from './12-flyback-diode'
import { motorSpeed } from './13-motor-speed'
import { relayLesson } from './14-relay'
import { guardDog } from './c1-guard-dog'
import { roomWatch } from './c2-room-watch'
import { lightHunt } from './c3-light-hunt'
import { smartDoorbell } from './c4-smart-doorbell'
import { luckyButton } from './c5-lucky-button'

/** Stage 1 lessons (1 to 9), then the motor lessons (10 to 14), then the challenges */
export const LESSONS: Lesson[] = [
  firstLight, pushButton, turnAKnob, nightLight, mixColours, temperature, distanceAlarm, moveAServo, roomMonitor,
  twoThings, motorSwitch, flybackDiode, motorSpeed, relayLesson,
  guardDog, roomWatch, lightHunt, smartDoorbell, luckyButton,
]
