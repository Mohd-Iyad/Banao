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
import { screen } from './15-screen'
import { motionAlarm } from './16-motion'
import { esp32 } from './17-esp32'
import { wifi } from './18-wifi'
import { talk } from './19-talk'
import { shift } from './20-shift'
import { interrupts } from './21-interrupts'
import { timers } from './22-timers'
import { remember } from './23-remember'
import { fridgeAlarm } from './24-fridge-alarm'
import { carGate } from './25-car-gate'
import { guardDog } from './c1-guard-dog'
import { roomWatch } from './c2-room-watch'
import { lightHunt } from './c3-light-hunt'
import { smartDoorbell } from './c4-smart-doorbell'
import { luckyButton } from './c5-lucky-button'

/** Stage 1 lessons (1 to 9), then motors and power (10 to 14), screens, sensors and Wi-Fi (15 to 18), and the challenges */
export const LESSONS: Lesson[] = [
  firstLight, pushButton, turnAKnob, nightLight, mixColours, temperature, distanceAlarm, moveAServo, roomMonitor,
  twoThings, motorSwitch, flybackDiode, motorSpeed, relayLesson,
  screen, motionAlarm, esp32, wifi,
  talk, shift, interrupts, timers, remember, fridgeAlarm, carGate,
  guardDog, roomWatch, lightHunt, smartDoorbell, luckyButton,
]
