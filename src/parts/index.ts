import type { PartDef } from './def'
import { uno } from './uno'
import { mega, nano } from './avr-boards'
import { esp32, esp8266 } from './esp'
import { breadboard } from './breadboard'
import { led, rgbled } from './lights'
import { capacitor, diode, ecap, inductor, resistor, zener } from './basic'
import { hc00, hc04, hc08, hc32, hc86, timer555 } from './chips'
import { lcd1602, oled, sevenseg } from './displays'
import { button, potentiometer, slideSwitch } from './inputs'
import { dht11, dht22, hcsr04, ir, ldr } from './sensors'
import { bluetooth, stepper } from './gadgets'
import { encoder } from './hands'
import { flame, rain, sound, touch } from './module-sensors'
import { fourdigit, joystick, rfid, rtc, tilt } from './gear'
import { keypad, remote } from './keys'
import { lcd16, matrix, neopixel } from './more-lights'
import { gas, lm35, pir, soil } from './more-sensors'
import { buzzer, motor, servo } from './movement'
import { battery9v, supply } from './power'
import { lm317, reg7805 } from './regulators'
import { siggen } from './siggen'
import { hc595, sdcard } from './spi-parts'
import { l298n, nmos, npn, opamp, pmos, pnp, relay } from './switching'

/** Every kind of part, by type */
export const PARTS: Record<string, PartDef> = {
  uno, nano, mega, esp32, esp8266, breadboard, led, rgbled, neopixel, sevenseg, fourdigit, matrix, lcd1602, lcd16, oled, resistor, button, switch: slideSwitch, potentiometer, encoder, joystick, keypad, remote, bluetooth, ldr, ir, hcsr04, dht11, dht22, lm35, pir, touch, sound, flame, rain, soil, gas, tilt, rtc, rfid, sdcard, buzzer, servo, stepper,
  battery9v, supply, siggen, reg7805, lm317, motor, l298n, relay, npn, pnp, nmos, pmos, diode, zener, capacitor, ecap, inductor, timer555, hc08, hc32, hc04, hc00, hc86, opamp, hc595,
}
