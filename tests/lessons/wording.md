# Words used in the lessons

Use the same plain words everywhere. Explain a term the first time it appears.

| Term | What we write | First explained |
|---|---|---|
| voltage | the push that moves electricity, measured in volts (V) | 1 |
| current | electricity, "electricity flows" | 1 |
| resistor | slows the electricity down | 1 |
| GND, ground | the way back for electricity; later "the shared ground" | 1 |
| HIGH / LOW | on, about 5 V / off, 0 V | 1 |
| variable | a box with a name | 2 |
| pull-down resistor | holds the pin at 0 V until you press | 2 |
| Serial monitor | the place where the board prints | 2 |
| analog value | a number from 0 to 1023 | 3 |
| condition, `if` | a question, with yes or no | 3 |
| light sensor value | darkness: a bigger number means a darker room | 4 |
| random | by chance | 5 |
| humidity | how damp the air is, in percent | 6 |
| `&&` / `\|\|` / `!` | and / or / not | 6, 6, 10 |
| Sensors and controls | the panel that opens when the circuit runs, with every slider, switch and button. Always written **Sensors and controls** | 4 |
| the small thing | a ball, a cup, a toy car or a cat that can be dragged in front of a sensor. Its kind is a surprise, so no text names it | 7 |
| echo pulse | the time until the echo comes back | 7 |
| angle | degrees; a square corner is 90 | 8 |
| `while` / `for` | does it as long as the answer is yes / counts for you | 8, 12 |
| `millis()` | a clock that never stops | 10 |
| MOSFET, gate | a switch with no moving parts, and the leg that works it | 11 |
| flyback diode, spike | a one-way street that catches a short jump of high voltage | 12 |
| PWM | on and off very fast | 13 |
| relay, NO, NC | a switch with a magnet; open, or closed, while it rests | 14 |
| library | code that other people wrote | 15 |
| I2C | a way to talk over two wires | 15 |
| screen address | its number on the two wires, `0x27`, sometimes `0x3F` | 15 |
| place, line | where a letter goes; both count from 0 | 15 |
| motion sensor | notices when the heat of a warm body moves | 16 |
| active buzzer | makes its own sound and needs only HIGH | 16 |
| `!=` | is not the same as | 16 |
| ESP32 | another board: its pins give and take 3.3 V, never more | 17 |
| analog value on the ESP32 | a number from 0 to 4095 | 17 |
| stand-in chip | what Banao runs in place of a real ESP32; slower, same results | 17 |
| practice Wi-Fi | Banao-WiFi: not real, nothing leaves the page | 18 |
| status light | an LED that tells how it is going | 18 |
| IP address | four numbers where other machines find the board | 18 |
| send box | the box under the Serial monitor, with the button Send | 19 |
| pattern of a letter | on and off, very fast, on one wire (pin 1) | 19 |
| `char` | a box for one letter, written between two small marks | 19 |
| shift register | takes 8 answers one by one and shows them all at once | 20 |
| DATA, CLOCK, LATCH | the answers; here is the next one; now show them all | 20 |
| `0b` | a number written with 1 and 0, where 1 is on | 20 |
| SPI | the fast helper for pins 11 and 13 | 20 |
| interrupt | the board stops, runs a small part of the code at once, and goes back | 21 |
| `volatile` | can change at any moment, so always look again | 21 |
| timer, beat | a small clock inside the chip, and each time it calls | 22 |
| millionths of a second | what `Timer1` counts in; one second is 1000000 | 22 |
| EEPROM, place | a second memory that stays after a restart, like a notebook, and where in it a number stands | 23 |
| symptom | what you see when something does not work | 24 |
| repair | change one thing, then test again | 24 |

Not used: just, simply, easy, obviously, wrong answer, "you forgot". Feedback says what the board did, never whose fault it is.
