import type { BoardType } from '../compiler/boards'

// Help for the words students meet in Arduino code. Written for Banao, for readers from grade 5 up.
export interface Word {
  word: string
  /** A few words, shown beside it in the list */
  short: string
  /** One plain sentence */
  help: string
  /** How it is written */
  example?: string
}
const w = (word: string, short: string, help: string, example?: string): Word => ({ word, short, help, example })

export const WORDS: Word[] = [
  w('setup', 'runs once at the start', 'The board does everything in setup one time, when it starts.', 'void setup() { }'),
  w('loop', 'runs again and again', 'The board does everything in loop from top to bottom, again and again.', 'void loop() { }'),
  w('pinMode', 'choose what a pin does', 'Says if a pin sends power out (OUTPUT) or listens (INPUT).', 'pinMode(13, OUTPUT);'),
  w('digitalWrite', 'turn a pin on or off', 'Turns a pin fully on (HIGH, 5 volts) or fully off (LOW, 0 volts).', 'digitalWrite(13, HIGH);'),
  w('digitalRead', 'is a pin on or off?', 'Looks at a pin and answers HIGH if it has power or LOW if it does not.', 'int pressed = digitalRead(2);'),
  w('analogRead', 'measure a pin, 0 to 1023', 'Measures the voltage at pins A0 to A5 and gives a number from 0 (0 volts) to 1023 (5 volts).', 'int value = analogRead(A0);'),
  w('analogWrite', 'set a level, 0 to 255', 'Makes a pin partly on, from 0 (off) to 255 (full), and works only on pins with a ~ mark.', 'analogWrite(9, 128);'),
  w('delay', 'wait, in milliseconds', 'Makes the board stop and wait, and 1000 means one second.', 'delay(1000);'),
  w('delayMicroseconds', 'wait a very tiny time', 'Waits for millionths of a second, which some sensors need.', 'delayMicroseconds(10);'),
  w('millis', 'time since the start', 'Tells how many milliseconds have passed since the board started, without waiting.', 'unsigned long now = millis();'),
  w('micros', 'time in tiny steps', 'Tells how many millionths of a second have passed since the board started.', 'unsigned long now = micros();'),
  w('HIGH', 'on, 5 volts', 'HIGH means on: the pin is at about 5 volts.', 'digitalWrite(13, HIGH);'),
  w('LOW', 'off, 0 volts', 'LOW means off: the pin is at 0 volts.', 'digitalWrite(13, LOW);'),
  w('OUTPUT', 'the pin sends power', 'Use OUTPUT for a pin that turns something on, such as an LED or a buzzer.', 'pinMode(13, OUTPUT);'),
  w('INPUT', 'the pin listens', 'Use INPUT for a pin that reads something, such as a button or a sensor.', 'pinMode(2, INPUT);'),
  w('INPUT_PULLUP', 'listens, normally HIGH', 'The pin listens and stays HIGH by itself, so a button to GND makes it LOW when pressed.', 'pinMode(2, INPUT_PULLUP);'),
  w('LED_BUILTIN', 'the small light on the board', 'The number of the pin joined to the small light on the board, which is 13.', 'pinMode(LED_BUILTIN, OUTPUT);'),
  w('Serial', 'talks to the Serial monitor', 'Serial sends text between the board and the Serial monitor below the code.', 'Serial.begin(9600);'),
  w('Serial.begin', 'start the Serial monitor', 'Starts the Serial monitor, and it goes once in setup.', 'Serial.begin(9600);'),
  w('Serial.println', 'print, then a new line', 'Shows a number or text in the Serial monitor, then starts a new line.', 'Serial.println(value);'),
  w('Serial.print', 'print on the same line', 'Shows a number or text in the Serial monitor and stays on the same line.', 'Serial.print("Light: ");'),
  w('Serial.available', 'has any text arrived?', 'Tells how many letters are waiting from the send box under the Serial monitor.', 'if (Serial.available() > 0)'),
  w('Serial.read', 'take one letter', 'Takes the next letter you sent from the Serial monitor.', 'char letter = Serial.read();'),
  w('Serial.parseInt', 'take a whole number', 'Waits for a whole number you sent from the Serial monitor and gives it to your code.', 'int number = Serial.parseInt();'),
  w('Serial.readString', 'take all the text', 'Takes all the text you sent from the Serial monitor.', 'String text = Serial.readString();'),
  w('Serial.readStringUntil', 'take text up to a letter', 'Takes the text you sent, up to the letter you choose.', "String text = Serial.readStringUntil('\\n');"),
  w('if', 'do this only when true', 'Asks a question, and does the lines inside { } only when the answer is yes.', 'if (value > 500) { }'),
  w('else', 'otherwise, do this', 'Goes after an if, and its lines run only when the answer was no.', 'else { }'),
  w('for', 'repeat, counting', 'Repeats the lines inside { } while it counts.', 'for (int i = 0; i < 5; i++) { }'),
  w('while', 'repeat as long as true', 'Repeats the lines inside { } for as long as the answer is yes.', 'while (digitalRead(2) == LOW) { }'),
  w('switch', 'choose between many', 'Looks at one value and jumps to the case that matches it.', 'switch (number) { }'),
  w('case', 'one choice in a switch', 'One of the choices in a switch, and it ends with break.', 'case 1:'),
  w('break', 'leave this loop now', 'Leaves the loop or switch at once and goes on with the code after it.', 'break;'),
  w('return', 'end and give an answer', 'Ends a function, and can give a value back to the code that asked.', 'return value;'),
  w('void', 'gives nothing back', 'Goes before a function that does a job but gives no value back.', 'void blink() { }'),
  w('int', 'a whole number', 'Makes a box for a whole number, from -32768 to 32767.', 'int value = 0;'),
  w('long', 'a big whole number', 'Makes a box for a big whole number, up to about 2 billion.', 'long distance = 0;'),
  w('unsigned', 'only 0 and above', 'The number can never be below 0, so it can count twice as high.', 'unsigned long start = millis();'),
  w('float', 'a number with a point', 'Makes a box for a number with a decimal point, such as 23.5.', 'float temperature = 23.5;'),
  w('bool', 'true or false', 'Makes a box that holds only true or false.', 'bool on = false;'),
  w('true', 'yes', 'true means yes.', 'bool on = true;'),
  w('false', 'no', 'false means no.', 'bool on = false;'),
  w('byte', 'a number, 0 to 255', 'Makes a small box for a whole number from 0 to 255.', 'byte level = 100;'),
  w('char', 'one letter', 'Makes a box for one letter, written between single quotes.', "char letter = 'a';"),
  w('String', 'some text', 'Makes a box for text, written between double quotes.', 'String name = "Asha";'),
  w('const', 'never changes', 'The value stays the same for the whole program, which is good for pin numbers.', 'const int LED = 9;'),
  w('map', 'change to a new range', 'Changes a number from one range to another, such as 0 to 1023 into 0 to 180.', 'map(value, 0, 1023, 0, 180)'),
  w('constrain', 'keep between two limits', 'Keeps a number between a lowest and a highest value.', 'constrain(value, 0, 255)'),
  w('random', 'pick a surprise number', 'Picks a number by chance, and the last number itself is never picked.', 'random(1, 7)'),
  w('randomSeed', 'mix up the chance', 'Makes random start in a different place each time, and it goes once in setup.', 'randomSeed(analogRead(A0));'),
  w('abs', 'without the minus sign', 'Gives the size of a number without its minus sign.', 'abs(-5)'),
  w('min', 'the smaller of two', 'Gives the smaller of two numbers.', 'min(value, 100)'),
  w('max', 'the bigger of two', 'Gives the bigger of two numbers.', 'max(value, 10)'),
  w('tone', 'play a sound', 'Plays a note on a buzzer, and a bigger number makes a higher sound.', 'tone(8, 440);'),
  w('noTone', 'stop the sound', 'Stops the sound that tone started.', 'noTone(8);'),
  w('pulseIn', 'time a pulse', 'Waits for a pulse on a pin and tells how long it lasted, in millionths of a second.', 'long time = pulseIn(7, HIGH);'),
  w('Servo', 'a servo motor', 'Makes a name for a servo motor, and needs #include <Servo.h> at the top.', 'Servo arm;'),
  w('Servo.attach', 'choose the servo pin', 'Tells the servo which pin its signal wire is on.', 'arm.attach(9);'),
  w('Servo.write', 'turn to an angle', 'Turns the servo arm to an angle from 0 to 180 degrees.', 'arm.write(90);'),
  w('Servo.read', 'the last angle', 'Tells the last angle you gave the servo.', 'int angle = arm.read();'),
  w('Servo.detach', 'let the servo rest', 'Stops sending signals to the servo.', 'arm.detach();'),
  w('DHT', 'a temperature sensor', 'Makes a name for a temperature and humidity sensor, and needs #include <DHT.h> at the top.', 'DHT dht(2, DHT11);'),
  w('DHT.begin', 'start the sensor', 'Starts the temperature and humidity sensor, and it goes once in setup.', 'dht.begin();'),
  w('DHT.readTemperature', 'how warm, in °C', 'Asks the sensor for the temperature in degrees Celsius.', 'float t = dht.readTemperature();'),
  w('DHT.readHumidity', 'how damp the air is', 'Asks the sensor how damp the air is, from 0 to 100 percent.', 'float h = dht.readHumidity();'),
  w('LiquidCrystal_I2C', 'a screen with letters', 'Makes a name for a screen: its address, how many letters fit on a line, and how many lines.', 'LiquidCrystal_I2C lcd(0x27, 16, 2);'),
  w('LiquidCrystal_I2C.init', 'start the screen', 'Starts the screen, and it goes once in setup.', 'lcd.init();'),
  w('LiquidCrystal_I2C.backlight', 'light on behind the text', 'Turns on the light behind the letters, so you can read them.', 'lcd.backlight();'),
  w('LiquidCrystal_I2C.setCursor', 'choose where to write', 'Chooses the place (0 to 15) and the line (0 or 1) for the next letter.', 'lcd.setCursor(0, 1);'),
  w('LiquidCrystal_I2C.print', 'write on the screen', 'Shows a number or text on the screen.', 'lcd.print("Hello");'),
  w('LiquidCrystal_I2C.clear', 'empty the screen', 'Takes all letters off the screen and goes back to the start.', 'lcd.clear();'),
  w('Adafruit_SSD1306', 'an OLED screen', 'Makes a name for an OLED screen: how wide it is, how high it is, and the wires it uses.', 'Adafruit_SSD1306 display(128, 64, &Wire, -1);'),
  w('Adafruit_SSD1306.begin', 'start the screen', 'Starts the OLED screen, and it goes once in setup.', 'display.begin(SSD1306_SWITCHCAPVCC, 0x3C);'),
  w('Adafruit_SSD1306.clearDisplay', 'start an empty picture', 'Makes the next picture empty, so that you can draw again.', 'display.clearDisplay();'),
  w('Adafruit_SSD1306.setTextSize', 'how big the letters are', 'Chooses the size of the letters, and 1 is the smallest.', 'display.setTextSize(2);'),
  w('Adafruit_SSD1306.setTextColor', 'light or dark letters', 'Chooses if letters light up, and without it they may not show.', 'display.setTextColor(SSD1306_WHITE);'),
  w('Adafruit_SSD1306.setCursor', 'choose where to write', 'Chooses how far to the right (0 to 127) and how far down (0 to 63) the text starts.', 'display.setCursor(0, 20);'),
  w('Adafruit_SSD1306.print', 'write in the picture', 'Puts a number or text in the picture, and it shows when you send the picture to the screen.', 'display.print("Hello");'),
  w('U8G2.clearBuffer', 'start an empty picture', 'Makes the next picture empty, so that you can draw again.', 'u8g2.clearBuffer();'),
  w('U8G2.setFont', 'choose the letters', 'Chooses the letters, and the number in the name says how big they are.', 'u8g2.setFont(u8g2_font_6x12_tf);'),
  w('U8G2.drawStr', 'write in the picture', 'Writes text, and the two numbers say how far to the right it starts and how far down the letters stand.', 'u8g2.drawStr(0, 12, "Hello");'),
  w('U8G2.sendBuffer', 'show the picture', 'Sends the finished picture to the screen, and without it nothing changes there.', 'u8g2.sendBuffer();'),
  w('Adafruit_SSD1306.display', 'show the picture', 'Sends the finished picture to the screen, and without it nothing changes there.', 'display.display();'),
  w('attachInterrupt', 'jump when a pin changes', 'Runs a function at once when pin 2 or 3 changes, whatever the board is doing.', 'attachInterrupt(digitalPinToInterrupt(2), pressed, FALLING);'),
  w('volatile', 'can change at any time', 'Goes before a variable that an interrupt can change.', 'volatile int count = 0;'),
  w('isnan', 'is it not a number?', 'Answers yes when a sensor gave no proper number.', 'if (isnan(t)) { }'),
]

const ESP: Word[] = [
  w('digitalWrite', 'turn a pin on or off', 'Turns a pin fully on (HIGH, 3.3 volts) or fully off (LOW, 0 volts).', 'digitalWrite(4, HIGH);'),
  w('HIGH', 'on, 3.3 volts', 'HIGH means on: the pin is at about 3.3 volts on this board.', 'digitalWrite(4, HIGH);'),
  w('analogWrite', 'set a level, 0 to 255', 'Makes a pin partly on, from 0 (off) to 255 (full).', 'analogWrite(5, 128);'),
  w('int', 'a whole number', 'Makes a box for a whole number, up to about 2 billion on this board.', 'int value = 0;'),
  w('attachInterrupt', 'jump when a pin changes', 'Runs a function at once when a pin changes, whatever the board is doing.', 'attachInterrupt(digitalPinToInterrupt(4), pressed, FALLING);'),
  w('IRAM_ATTR', 'for interrupt functions', 'Goes before the name of a function that an interrupt runs, so that the board finds it fast.', 'void IRAM_ATTR pressed() { }'),
  w('WiFi', 'the radio of the board', 'WiFi joins the board to a network, and in Banao the practice network is called Banao-WiFi.', 'WiFi.begin("Banao-WiFi", "password");'),
  w('WiFi.begin', 'join a network', 'Starts to join a network, with its name and password, and takes a few seconds.', 'WiFi.begin("Banao-WiFi", "password");'),
  w('WiFi.status', 'are we online yet?', 'Tells how the joining goes, and WL_CONNECTED means it worked.', 'while (WiFi.status() != WL_CONNECTED) { }'),
  w('WiFi.localIP', 'the address of the board', 'Gives the address that the network gave to the board.', 'Serial.println(WiFi.localIP());'),
  w('WiFi.disconnect', 'leave the network', 'Leaves the network and turns the radio off.', 'WiFi.disconnect();'),
  w('WL_CONNECTED', 'the network answered', 'This is what WiFi.status() gives when the board is on the network.', 'if (WiFi.status() == WL_CONNECTED) { }'),
]
const ESP32: Word[] = [
  w('analogRead', 'measure a pin, 0 to 4095', 'Measures the voltage at a pin such as 34 and gives a number from 0 (0 volts) to 4095 (3.3 volts).', 'int value = analogRead(34);'),
  w('LED_BUILTIN', 'the small light on the board', 'The number of the pin joined to the small blue light on the board, which is 2.', 'pinMode(LED_BUILTIN, OUTPUT);'),
  w('INPUT_PULLDOWN', 'listens, normally LOW', 'The pin listens and stays LOW by itself, so a button to 3V3 makes it HIGH when pressed.', 'pinMode(4, INPUT_PULLDOWN);'),
  w('Servo', 'a servo motor', 'Makes a name for a servo motor, and needs #include <ESP32Servo.h> at the top.', 'Servo arm;'),
  w('ledcAttach', 'get a pin ready to dim', 'Gets a pin ready for dimming: the pin, how many times a second it blinks, and 8 for levels 0 to 255.', 'ledcAttach(5, 5000, 8);'),
  w('ledcWrite', 'set a level, 0 to 255', 'Sets how bright or fast something is, on a pin you got ready with ledcAttach.', 'ledcWrite(5, 128);'),
  w('dacWrite', 'give any voltage', 'Makes pin 25 or 26 give a steady voltage, from 0 (0 volts) to 255 (3.3 volts).', 'dacWrite(25, 128);'),
  w('analogReadMilliVolts', 'measure in millivolts', 'Measures the voltage at a pin, and 1000 means one volt.', 'int mv = analogReadMilliVolts(34);'),
]
const ESP8266: Word[] = [
  w('analogRead', 'measure pin A0, 0 to 1023', 'Measures the voltage at pin A0 and gives a number from 0 (0 volts) to 1023 (3.3 volts).', 'int value = analogRead(A0);'),
  w('LED_BUILTIN', 'the small light on the board', 'The pin of the small blue light, which is D4, and this light is on when the pin is LOW.', 'pinMode(LED_BUILTIN, OUTPUT);'),
]
const over = (...lists: Word[][]) => [...new Map(lists.flat().map(x => [x.word, x])).values()]
const FOR: Record<BoardType, Word[]> = { uno: WORDS, esp32: over(WORDS, ESP, ESP32), esp8266: over(WORDS, ESP, ESP8266) }
const LOOKUP = Object.fromEntries(Object.entries(FOR).map(([b, list]) => [b, new Map(list.map(x => [x.word, x]))])) as Record<BoardType, Map<string, Word>>
/** The words of this board. Some mean something else on another one: HIGH is 5 volts or 3.3 volts. */
export const wordsOf = (b: BoardType) => FOR[b]
export const findWord = (word: string, b: BoardType) => LOOKUP[b].get(word)
