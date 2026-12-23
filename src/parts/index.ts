import type { PartDef } from './def'
import { uno } from './uno'
import { esp32, esp8266 } from './esp'
import { breadboard } from './breadboard'
import { led, rgbled } from './lights'
import { capacitor, diode, ecap, inductor, resistor } from './basic'
import { lcd1602, oled, sevenseg } from './displays'
import { button, potentiometer, slideSwitch } from './inputs'
import { dht11, hcsr04, ir, ldr } from './sensors'
import { bluetooth, stepper } from './gadgets'
import { fourdigit, joystick, rfid, rtc, tilt } from './gear'
import { keypad, remote } from './keys'
import { lcd16, matrix, neopixel } from './more-lights'
import { gas, lm35, pir, soil } from './more-sensors'
import { buzzer, motor, servo } from './movement'
import { battery9v, supply } from './power'
import { l298n, nmos, npn, opamp, pmos, pnp, relay } from './switching'

/** Every kind of part, by type */
export const PARTS: Record<string, PartDef> = {
  uno, esp32, esp8266, breadboard, led, rgbled, neopixel, sevenseg, fourdigit, matrix, lcd1602, lcd16, oled, resistor, button, switch: slideSwitch, potentiometer, joystick, keypad, remote, bluetooth, ldr, ir, hcsr04, dht11, lm35, pir, soil, gas, tilt, rtc, rfid, buzzer, servo, stepper,
  battery9v, supply, motor, l298n, relay, npn, pnp, nmos, pmos, diode, capacitor, ecap, inductor, opamp,
}
