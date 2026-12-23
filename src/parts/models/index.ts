import type { MakeModel } from './types'
import { capacitor, diode, ecap, inductor, resistor } from './basic'
import { lcd16, lcd1602, oled, sevenseg } from './displays'
import { gas, lm35, pir, soil } from './detectors'
import { l298n } from './driver'
import { esp } from './esp'
import { bluetooth, stepper } from './gadgets'
import { fourdigit, joystick, rtc, tilt } from './gear'
import { button, potentiometer, slideSwitch } from './inputs'
import { keypad, remote } from './keys'
import { led, rgbled } from './lights'
import { matrix, neopixel } from './more-lights'
import { buzzer, motor, servo } from './movement'
import { battery9v, supply } from './power'
import { dht11, hcsr04, ir, ldr } from './sensors'
import { rfid } from './rfid'
import { nmos, npn, opamp, pmos, pnp, relay } from './switching'
import { uno } from './uno'

/** How each kind of part behaves in the circuit. A breadboard only joins holes, so it has no model. */
export const MODELS: Record<string, MakeModel> = {
  uno, led, rgbled, resistor, diode, capacitor, ecap, inductor, button, potentiometer, ldr, ir, hcsr04, dht11,
  buzzer, servo, motor, battery9v, supply, npn, pnp, nmos, pmos, opamp, relay,
  esp32: esp('esp32'), esp8266: esp('esp8266'), lcd1602, oled, sevenseg, switch: slideSwitch, pir, soil, gas, lm35, l298n,
  keypad, remote, lcd16, neopixel, matrix, stepper, bluetooth, joystick, fourdigit, rtc, rfid, tilt,
}
