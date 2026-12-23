// Words the board knows, used for "Did you mean" and for saying what goes in the brackets.
import { type BoardType, isAvr } from './boards.ts'

/** name: [fewest things, most things, what to put in the brackets] */
export const FUNCTIONS: Record<string, [number, number, string]> = {
  pinMode: [2, 2, 'a pin and a mode'], digitalWrite: [2, 2, 'a pin and HIGH or LOW'], digitalRead: [1, 1, 'a pin'],
  analogWrite: [2, 2, 'a pin and a number'], analogRead: [1, 1, 'a pin'], analogReference: [1, 1, 'a kind of reference'],
  delay: [1, 1, 'a number'], delayMicroseconds: [1, 1, 'a number'], millis: [0, 0, 'nothing'], micros: [0, 0, 'nothing'],
  map: [5, 5, 'five numbers'], constrain: [3, 3, 'three numbers'], min: [2, 2, 'two numbers'], max: [2, 2, 'two numbers'], abs: [1, 1, 'a number'],
  random: [1, 2, 'one or two numbers'], randomSeed: [1, 1, 'a number'], tone: [2, 3, 'a pin and a note number'], noTone: [1, 1, 'a pin'],
  pulseIn: [2, 3, 'a pin and HIGH or LOW'], sqrt: [1, 1, 'a number'], pow: [2, 2, 'two numbers'], attachInterrupt: [3, 3, 'an interrupt, the name of a part, and when'], shiftOut: [4, 4, 'two pins, an order and a number'], digitalPinToInterrupt: [1, 1, 'a pin'], detachInterrupt: [1, 1, 'an interrupt'], interrupts: [0, 0, 'nothing'], noInterrupts: [0, 0, 'nothing'],
}
/** Only on the ESP boards */
const ESP_FUNCTIONS: Record<BoardType, typeof FUNCTIONS> = {
  uno: {}, nano: {}, mega: {},
  esp32: {
    ledcAttach: [3, 3, 'a pin, a speed like 5000 and the number 8'], ledcWrite: [2, 2, 'a pin and a number'], ledcWriteTone: [2, 2, 'a pin and a note number'], ledcDetach: [1, 1, 'a pin'], dacWrite: [2, 2, 'pin 25 or 26 and a number from 0 to 255'],
    analogReadMilliVolts: [1, 1, 'a pin'], analogReadResolution: [1, 1, 'a number of bits'], analogWriteResolution: [2, 2, 'a pin and a number of bits'], analogWriteFrequency: [2, 2, 'a pin and a speed'], detachInterrupt: [1, 1, 'a pin'],
  },
  esp8266: { analogReadMilliVolts: [1, 1, 'a pin'], analogWriteRange: [1, 1, 'a number'], analogWriteResolution: [1, 1, 'a number of bits'], analogWriteFreq: [1, 1, 'a speed'], detachInterrupt: [1, 1, 'a pin'] },
}
export const functionsOf = (b: BoardType) => isAvr(b) ? FUNCTIONS : { ...FUNCTIONS, ...ESP_FUNCTIONS[b] }
export const CONSTANTS = ['HIGH', 'LOW', 'OUTPUT', 'INPUT', 'INPUT_PULLUP', 'LED_BUILTIN', 'true', 'false', 'A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'RISING', 'FALLING', 'CHANGE']
export const constantsOf = (b: BoardType) => b === 'uno' ? CONSTANTS : isAvr(b) ? [...CONSTANTS, 'A6', 'A7', ...(b === 'mega' ? ['A8', 'A9', 'A10', 'A11', 'A12', 'A13', 'A14', 'A15', 'Serial1', 'Serial2', 'Serial3'] : [])] : [...CONSTANTS.filter(c => !/^A\d$/.test(c)), 'INPUT_PULLDOWN', 'WL_CONNECTED', ...(b === 'esp8266' ? ['A0', 'D0', 'D1', 'D2', 'D3', 'D4', 'D5', 'D6', 'D7', 'D8'] : [])]
export const TYPES = ['void', 'int', 'long', 'float', 'double', 'bool', 'boolean', 'byte', 'char', 'unsigned', 'const', 'static', 'String', 'short', 'volatile', 'word', 'uint8_t', 'uint16_t', 'uint32_t', 'int8_t', 'int16_t', 'int32_t', 'size_t']
export const NUMBER_TYPES = ['int', 'long', 'float', 'double', 'bool', 'boolean', 'byte', 'unsigned', 'short', 'uint8_t', 'uint16_t', 'uint32_t', 'int8_t', 'int16_t', 'int32_t']
export const KEYWORDS = ['if', 'else', 'while', 'for', 'return', 'break', 'continue', 'do', 'switch', 'case', 'default']
/** C++ keeps these for itself, so they cannot be names */
export const RESERVED = [...KEYWORDS, 'new', 'delete', 'class', 'struct', 'enum', 'this', 'try', 'catch', 'throw', 'template', 'public', 'private', 'protected', 'operator', 'union', 'using', 'namespace', 'goto', 'register', 'signed', 'extern', 'inline', 'friend', 'virtual', 'typedef', 'typename', 'sizeof', 'and', 'or', 'not', 'xor', 'auto', 'asm', 'explicit', 'export', 'mutable']
/** What the things from each class can do: [fewest, most, what to put in the brackets] */
export const MEMBERS: Record<string, Record<string, [number, number, string]>> = {
  Serial: { begin: [1, 2, 'a speed'], print: [1, 2, 'something to show'], println: [0, 2, 'something to show'], available: [0, 0, 'nothing'], read: [0, 0, 'nothing'], write: [1, 2, 'a number'], parseInt: [0, 1, 'nothing'], parseFloat: [0, 1, 'nothing'], readString: [0, 0, 'nothing'], readStringUntil: [1, 1, "a letter in ' '"], flush: [0, 0, 'nothing'], end: [0, 0, 'nothing'], peek: [0, 0, 'nothing'], setTimeout: [1, 1, 'a number'] },
  Servo: { attach: [1, 3, 'a pin'], write: [1, 1, 'an angle'], writeMicroseconds: [1, 1, 'a number'], read: [0, 0, 'nothing'], detach: [0, 0, 'nothing'], attached: [0, 0, 'nothing'] },
  DHT: { begin: [0, 1, 'nothing'], readTemperature: [0, 2, 'nothing'], readHumidity: [0, 1, 'nothing'], computeHeatIndex: [2, 3, 'a temperature and a humidity'] },
  LiquidCrystal_I2C: {
    init: [0, 0, 'nothing'], begin: [0, 0, 'nothing'], backlight: [0, 0, 'nothing'], noBacklight: [0, 0, 'nothing'], print: [1, 2, 'something to show'], clear: [0, 0, 'nothing'], home: [0, 0, 'nothing'], setCursor: [2, 2, 'a place (0 to 15) and a line (0 or 1)'], write: [1, 1, 'a number'],
    createChar: [2, 2, 'a number from 0 to 7 and a list of 8 rows'], display: [0, 0, 'nothing'], noDisplay: [0, 0, 'nothing'], cursor: [0, 0, 'nothing'], noCursor: [0, 0, 'nothing'], blink: [0, 0, 'nothing'], noBlink: [0, 0, 'nothing'], scrollDisplayLeft: [0, 0, 'nothing'], scrollDisplayRight: [0, 0, 'nothing'],
  },
  Adafruit_SSD1306: {
    begin: [2, 4, 'SSD1306_SWITCHCAPVCC and an address like 0x3C'], display: [0, 0, 'nothing'], clearDisplay: [0, 0, 'nothing'], print: [1, 2, 'something to show'], println: [0, 2, 'something to show'], write: [1, 1, 'a number'],
    setCursor: [2, 2, 'how far right (0 to 127) and how far down (0 to 63)'], setTextSize: [1, 1, 'a size, such as 1 or 2'], setTextColor: [1, 2, 'SSD1306_WHITE'], setTextWrap: [1, 1, 'true or false'], setRotation: [1, 1, 'a number from 0 to 3'],
    drawPixel: [3, 3, 'a place (two numbers) and SSD1306_WHITE'], drawLine: [5, 5, 'two places (four numbers) and SSD1306_WHITE'], drawFastHLine: [4, 4, 'a place, a width and SSD1306_WHITE'], drawFastVLine: [4, 4, 'a place, a height and SSD1306_WHITE'],
    drawRect: [5, 5, 'a place, a width, a height and SSD1306_WHITE'], fillRect: [5, 5, 'a place, a width, a height and SSD1306_WHITE'], drawRoundRect: [6, 6, 'a place, a width, a height, a corner size and SSD1306_WHITE'], fillRoundRect: [6, 6, 'a place, a width, a height, a corner size and SSD1306_WHITE'],
    drawCircle: [4, 4, 'a middle (two numbers), a size and SSD1306_WHITE'], fillCircle: [4, 4, 'a middle (two numbers), a size and SSD1306_WHITE'], drawTriangle: [7, 7, 'three places (six numbers) and SSD1306_WHITE'], fillTriangle: [7, 7, 'three places (six numbers) and SSD1306_WHITE'],
    drawBitmap: [6, 6, 'a place, a picture, a width, a height and SSD1306_WHITE'], fillScreen: [1, 1, 'SSD1306_WHITE'], invertDisplay: [1, 1, 'true or false'], dim: [1, 1, 'true or false'], width: [0, 0, 'nothing'], height: [0, 0, 'nothing'],
  },
  LiquidCrystal: {
    begin: [2, 3, 'how many letters fit on a line and how many lines: 16, 2'], print: [1, 2, 'something to show'], clear: [0, 0, 'nothing'], home: [0, 0, 'nothing'], setCursor: [2, 2, 'a place (0 to 15) and a line (0 or 1)'], write: [1, 1, 'a number'],
    createChar: [2, 2, 'a number from 0 to 7 and a list of 8 rows'], display: [0, 0, 'nothing'], noDisplay: [0, 0, 'nothing'], cursor: [0, 0, 'nothing'], noCursor: [0, 0, 'nothing'], blink: [0, 0, 'nothing'], noBlink: [0, 0, 'nothing'], scrollDisplayLeft: [0, 0, 'nothing'], scrollDisplayRight: [0, 0, 'nothing'], autoscroll: [0, 0, 'nothing'], noAutoscroll: [0, 0, 'nothing'],
  },
  Keypad: { getKey: [0, 0, 'nothing'], getKeys: [0, 0, 'nothing'], waitForKey: [0, 0, 'nothing'], getState: [0, 0, 'nothing'], isPressed: [1, 1, "a letter in ' '"], setDebounceTime: [1, 1, 'a number'], setHoldTime: [1, 1, 'a number'], addEventListener: [1, 1, 'the name of a function'] },
  Stepper: { setSpeed: [1, 1, 'how many turns a minute, such as 10'], step: [1, 1, 'a number of steps'] },
  SoftwareSerial: { begin: [1, 4, 'a speed'], print: [1, 2, 'something to send'], println: [0, 2, 'something to send'], available: [0, 0, 'nothing'], read: [0, 0, 'nothing'], write: [1, 2, 'a number'], peek: [0, 0, 'nothing'], listen: [0, 0, 'nothing'], isListening: [0, 0, 'nothing'], end: [0, 0, 'nothing'], parseInt: [0, 1, 'nothing'], readString: [0, 0, 'nothing'], readStringUntil: [1, 1, "a letter in ' '"], setTimeout: [1, 1, 'a number'] },
  Adafruit_NeoPixel: {
    begin: [0, 0, 'nothing'], show: [0, 0, 'nothing'], clear: [0, 0, 'nothing'], setPixelColor: [2, 5, 'which light, and how much red, green and blue'], setBrightness: [1, 1, 'a number from 0 to 255'], fill: [0, 3, 'a colour'], Color: [3, 4, 'how much red, green and blue'], ColorHSV: [1, 3, 'a number from 0 to 65535'],
    numPixels: [0, 0, 'nothing'], getPixelColor: [1, 1, 'which light'], getBrightness: [0, 0, 'nothing'], rainbow: [0, 5, 'where the rainbow starts'],
  },
  LedControl: { shutdown: [2, 2, 'the number of the display (0) and true or false'], setIntensity: [2, 2, 'the number of the display (0) and a level from 0 to 15'], clearDisplay: [1, 1, 'the number of the display (0)'], setLed: [4, 4, 'the display (0), a row, a column, and true or false'], setRow: [3, 3, 'the display (0), a row and a number'], setColumn: [3, 3, 'the display (0), a column and a number'], setDigit: [4, 4, 'the display (0), a place, a number and false'], setChar: [4, 4, 'the display (0), a place, a letter and false'] },
  RTC_DS3231: { begin: [0, 1, 'nothing'], now: [0, 0, 'nothing'], adjust: [1, 1, 'a date and time, such as DateTime(2026, 1, 31, 10, 30, 0)'], lostPower: [0, 0, 'nothing'], getTemperature: [0, 0, 'nothing'], setAlarm1: [2, 2, 'a time and a kind, such as DS3231_A1_Second'], setAlarm2: [2, 2, 'a time and a kind, such as DS3231_A2_Minute'], clearAlarm: [1, 1, '1 or 2'], alarmFired: [1, 1, '1 or 2'], disableAlarm: [1, 1, '1 or 2'], writeSqwPinMode: [1, 1, 'DS3231_OFF or DS3231_SquareWave1Hz'], readSqwPinMode: [0, 0, 'nothing'], enable32K: [0, 0, 'nothing'], disable32K: [0, 0, 'nothing'], isEnabled32K: [0, 0, 'nothing'] },
  RTC_DS1307: { begin: [0, 1, 'nothing'], now: [0, 0, 'nothing'], adjust: [1, 1, 'a date and time, such as DateTime(2026, 1, 31, 10, 30, 0)'], isrunning: [0, 0, 'nothing'] },
  Encoder: { read: [0, 0, 'nothing'], write: [1, 1, 'a number'], readAndReset: [0, 0, 'nothing'] },
  TM1637Display: { setBrightness: [1, 2, 'a number from 0 to 7'], showNumberDec: [1, 4, 'a number'], showNumberDecEx: [1, 5, 'a number, and 0b01000000 for the two dots'], showNumberHexEx: [1, 5, 'a number'], setSegments: [1, 3, 'a list of 4 numbers'], clear: [0, 0, 'nothing'], encodeDigit: [1, 1, 'a number from 0 to 15'] },
  MFRC522: { PCD_Init: [0, 2, 'nothing'], PICC_IsNewCardPresent: [0, 0, 'nothing'], PICC_ReadCardSerial: [0, 0, 'nothing'], PICC_HaltA: [0, 0, 'nothing'], PCD_StopCrypto1: [0, 0, 'nothing'], PCD_DumpVersionToSerial: [0, 0, 'nothing'], PICC_DumpToSerial: [1, 1, '&(rfid.uid)'] },
  MPU6050: { initialize: [0, 0, 'nothing'], testConnection: [0, 0, 'nothing'], getMotion6: [6, 6, 'six names with a & in front, such as &ax, &ay, &az, &gx, &gy, &gz'], getAcceleration: [3, 3, 'three names with a & in front, such as &x, &y, &z'], getRotation: [3, 3, 'three names with a & in front, such as &x, &y, &z'], setRate: [1, 1, 'a number from 0 to 255'], setIntDataReadyEnabled: [1, 1, 'true or false'], setIntMotionEnabled: [1, 1, 'true or false'], setMotionDetectionThreshold: [1, 1, 'a number from 0 to 255'], setMotionDetectionDuration: [1, 1, 'a number from 0 to 255'], setDHPFMode: [1, 1, 'MPU6050_DHPF_5'], getIntStatus: [0, 0, 'nothing'] },
  Adafruit_MPU6050: { begin: [0, 3, 'nothing'], getEvent: [3, 3, 'three names with a & in front: &a, &g, &temp'], setAccelerometerRange: [1, 1, 'MPU6050_RANGE_8_G'], setGyroRange: [1, 1, 'MPU6050_RANGE_500_DEG'], setFilterBandwidth: [1, 1, 'MPU6050_BAND_21_HZ'], setHighPassFilter: [1, 1, 'MPU6050_HIGHPASS_0_63_HZ'], setMotionDetectionThreshold: [1, 1, 'a number from 0 to 255'], setMotionDetectionDuration: [1, 1, 'a number from 0 to 255'], setInterruptPinLatch: [1, 1, 'true or false'], setInterruptPinPolarity: [1, 1, 'true or false'], setMotionInterrupt: [1, 1, 'true or false'], getMotionInterruptStatus: [0, 0, 'nothing'] },
  FastLED: { show: [0, 1, 'nothing'], clear: [0, 1, 'nothing'], setBrightness: [1, 1, 'a number from 0 to 255'], delay: [1, 1, 'a number'] },
  AccelStepper: { setMaxSpeed: [1, 1, 'how many steps in a second, such as 500'], setAcceleration: [1, 1, 'a number, such as 400'], setSpeed: [1, 1, 'how many steps in a second, such as 200'], moveTo: [1, 1, 'a place, counted in steps'], move: [1, 1, 'a number of steps'], run: [0, 0, 'nothing'], runSpeed: [0, 0, 'nothing'], runToPosition: [0, 0, 'nothing'], runToNewPosition: [1, 1, 'a place, counted in steps'], distanceToGo: [0, 0, 'nothing'], currentPosition: [0, 0, 'nothing'], setCurrentPosition: [1, 1, 'a number'], stop: [0, 0, 'nothing'] },
  SD: { begin: [0, 3, 'the pin of CS'], open: [1, 2, 'a name like "DATA.TXT", and FILE_WRITE to write'], exists: [1, 1, 'a name like "DATA.TXT"'], remove: [1, 1, 'a name like "DATA.TXT"'], mkdir: [1, 1, 'a name for a folder'], rmdir: [1, 1, 'the name of a folder'], rename: [2, 2, 'the old name and the new name'], end: [0, 0, 'nothing'], cardType: [0, 0, 'nothing'], cardSize: [0, 0, 'nothing'], totalBytes: [0, 0, 'nothing'], usedBytes: [0, 0, 'nothing'] },
  File: { print: [1, 2, 'something to write'], println: [0, 2, 'something to write'], write: [1, 2, 'a letter'], read: [0, 2, 'nothing'], peek: [0, 0, 'nothing'], available: [0, 0, 'nothing'], close: [0, 0, 'nothing'], flush: [0, 0, 'nothing'], size: [0, 0, 'nothing'], position: [0, 0, 'nothing'], seek: [1, 2, 'a place in the file'], name: [0, 0, 'nothing'], isDirectory: [0, 0, 'nothing'], openNextFile: [0, 1, 'nothing'], rewindDirectory: [0, 0, 'nothing'], readString: [0, 0, 'nothing'], readStringUntil: [1, 1, "a letter in ' '"], parseInt: [0, 1, 'nothing'], parseFloat: [0, 1, 'nothing'], readBytes: [2, 2, 'a list and how many'], setTimeout: [1, 1, 'a number'] },
  SPI: { begin: [0, 4, 'nothing'], transfer: [1, 2, 'a number'], end: [0, 0, 'nothing'], beginTransaction: [1, 1, 'SPISettings(1000000, MSBFIRST, SPI_MODE0)'], endTransaction: [0, 0, 'nothing'] },
  IrReceiver: { begin: [1, 3, 'a pin'], decode: [0, 1, 'nothing'], resume: [0, 0, 'nothing'] },
  IRrecv: { enableIRIn: [0, 1, 'nothing'], decode: [0, 1, '&results'], resume: [0, 0, 'nothing'] },
  WiFi: { begin: [1, 2, 'the name and the password of the network'], status: [0, 0, 'nothing'], localIP: [0, 0, 'nothing'], SSID: [0, 0, 'nothing'], isConnected: [0, 0, 'nothing'], mode: [1, 1, 'WIFI_STA'], disconnect: [0, 1, 'nothing'], reconnect: [0, 0, 'nothing'], setHostname: [1, 1, 'a name'] },
  HTTPClient: { begin: [1, 2, 'the address of a page, such as "https://example.com"'], GET: [0, 0, 'nothing'], POST: [1, 1, 'the text to send'], getString: [0, 0, 'nothing'], end: [0, 0, 'nothing'], addHeader: [2, 2, 'a name and a value'] },
  PubSubClient: { setServer: [2, 2, 'the name of a server and 1883'], setCallback: [1, 1, 'the name of a part of your code'], connect: [1, 7, 'a name for this board'], connected: [0, 0, 'nothing'], subscribe: [1, 2, 'a topic, such as "room/led"'], unsubscribe: [1, 1, 'a topic'], publish: [2, 4, 'a topic and a text'], loop: [0, 0, 'nothing'], state: [0, 0, 'nothing'], disconnect: [0, 0, 'nothing'], setBufferSize: [1, 1, 'a number'], setKeepAlive: [1, 1, 'seconds'] },
  WebServer: { begin: [0, 0, 'nothing'], on: [2, 3, 'a path, such as "/", and the name of a part'], handleClient: [0, 0, 'nothing'], send: [1, 3, '200, "text/html" and the page'], arg: [1, 1, 'a name'], hasArg: [1, 1, 'a name'], onNotFound: [1, 1, 'the name of a part'], sendHeader: [2, 3, 'a name and a value'], uri: [0, 0, 'nothing'] },
  TimerOne: {
    initialize: [0, 1, 'a time in millionths of a second'], setPeriod: [1, 1, 'a time in millionths of a second'], attachInterrupt: [1, 2, 'the name of a part'], detachInterrupt: [0, 0, 'nothing'], start: [0, 0, 'nothing'], stop: [0, 0, 'nothing'], restart: [0, 0, 'nothing'], resume: [0, 0, 'nothing'],
    pwm: [2, 3, 'pin 9 or 10 and a number from 0 to 1023'], setPwmDuty: [2, 2, 'pin 9 or 10 and a number from 0 to 1023'], disablePwm: [1, 1, 'pin 9 or 10'],
  },
  EEPROMClass: { get: [2, 2, 'a place and a box'], put: [2, 2, 'a place and a box'], read: [1, 1, 'a place'], write: [2, 2, 'a place and a number from 0 to 255'], update: [2, 2, 'a place and a number from 0 to 255'], length: [0, 0, 'nothing'] },
  Wire: { begin: [0, 2, 'nothing'], beginTransmission: [1, 1, 'an address'], endTransmission: [0, 1, 'nothing'], requestFrom: [2, 3, 'an address and a number'], write: [1, 2, 'a number'], read: [0, 0, 'nothing'], available: [0, 0, 'nothing'] },
}
/** Which library file each class or word comes from */
export const HEADER_OF: Record<string, string> = { Servo: 'Servo.h', DHT: 'DHT.h', DHT11: 'DHT.h', DHT22: 'DHT.h', Wire: 'Wire.h', EEPROM: 'EEPROM.h', Timer1: 'TimerOne.h', LiquidCrystal_I2C: 'LiquidCrystal_I2C.h', Adafruit_SSD1306: 'Adafruit_SSD1306.h', SSD1306_WHITE: 'Adafruit_SSD1306.h', SSD1306_SWITCHCAPVCC: 'Adafruit_SSD1306.h',
  U8G2_SSD1306_128X64_NONAME_F_HW_I2C: 'U8g2lib.h', U8G2_SSD1306_128X64_NONAME_1_HW_I2C: 'U8g2lib.h', U8G2_R0: 'U8g2lib.h', U8X8_SSD1306_128X64_NONAME_HW_I2C: 'U8x8lib.h',
  LiquidCrystal: 'LiquidCrystal.h', Keypad: 'Keypad.h', makeKeymap: 'Keypad.h', NO_KEY: 'Keypad.h', Stepper: 'Stepper.h', SoftwareSerial: 'SoftwareSerial.h', Adafruit_NeoPixel: 'Adafruit_NeoPixel.h', NEO_GRB: 'Adafruit_NeoPixel.h', NEO_KHZ800: 'Adafruit_NeoPixel.h',
  LedControl: 'LedControl.h', SPI: 'SPI.h', SPISettings: 'SPI.h', SD: 'SD.h', File: 'SD.h', FILE_WRITE: 'SD.h', FILE_READ: 'SD.h', IrReceiver: 'IRremote.h', IRrecv: 'IRremote.h', decode_results: 'IRremote.h', JsonDocument: 'ArduinoJson.h', StaticJsonDocument: 'ArduinoJson.h', DynamicJsonDocument: 'ArduinoJson.h', deserializeJson: 'ArduinoJson.h', serializeJson: 'ArduinoJson.h',
  RTC_DS3231: 'RTClib.h', RTC_DS1307: 'RTClib.h', DateTime: 'RTClib.h', TimeSpan: 'RTClib.h', TM1637Display: 'TM1637Display.h', MFRC522: 'MFRC522.h', MPU6050: 'MPU6050.h', Adafruit_MPU6050: 'Adafruit_MPU6050.h', FastLED: 'FastLED.h', CRGB: 'FastLED.h', CHSV: 'FastLED.h', AccelStepper: 'AccelStepper.h', Encoder: 'Encoder.h', HTTPClient: 'HTTPClient.h', WebServer: 'WebServer.h', PubSubClient: 'PubSubClient.h', ESP8266WebServer: 'ESP8266WebServer.h',
}
/** The ESP boards have their own servo and Wi-Fi files */
export const headersOf = (b: BoardType): Record<string, string> => isAvr(b) ? HEADER_OF : { ...HEADER_OF, Servo: b === 'esp32' ? 'ESP32Servo.h' : 'Servo.h', WiFi: b === 'esp32' ? 'WiFi.h' : 'ESP8266WiFi.h', WL_CONNECTED: b === 'esp32' ? 'WiFi.h' : 'ESP8266WiFi.h', HTTPClient: b === 'esp32' ? 'HTTPClient.h' : 'ESP8266HTTPClient.h' }
/** Library files Banao really has */
export const HEADERS = ['Servo.h', 'DHT.h', 'Wire.h', 'LiquidCrystal_I2C.h', 'Adafruit_SSD1306.h', 'Adafruit_GFX.h', 'U8g2lib.h', 'U8x8lib.h', 'ESP32Servo.h', 'WiFi.h', 'ESP8266WiFi.h', 'WiFiClient.h', 'WiFiClientSecure.h', 'HTTPClient.h', 'ESP8266HTTPClient.h', 'WebServer.h', 'ESP8266WebServer.h', 'PubSubClient.h', 'Adafruit_Sensor.h', 'DHT_U.h', 'EEPROM.h', 'NewPing.h', 'Bounce2.h', 'ezButton.h', 'TimerOne.h', 'Keypad.h', 'LiquidCrystal.h', 'Stepper.h', 'SoftwareSerial.h', 'Adafruit_NeoPixel.h', 'LedControl.h', 'SPI.h', 'SD.h', 'FS.h', 'IRremote.h', 'IRremote.hpp', 'ArduinoJson.h', 'RTClib.h', 'TM1637Display.h', 'MFRC522.h', 'MPU6050.h', 'Adafruit_MPU6050.h', 'FastLED.h', 'AccelStepper.h', 'Encoder.h', 'Preferences.h', 'Ticker.h', 'Arduino.h', 'math.h', 'stdlib.h', 'string.h', 'stdio.h']
/** Packed library files Banao has, by their name in public/compiler/v1/libs */
export const LIBRARIES = ['Servo', 'DHT_sensor_library', 'Adafruit_Unified_Sensor', 'Wire']
export const LIBRARIES_IN_WORDS = 'Banao has the usual ones, such as Servo, Stepper, DHT, Keypad, IRremote, LiquidCrystal, Adafruit_NeoPixel, FastLED, Wire, SPI, SD, TimerOne and ArduinoJson.'

/** Typing mistakes between two words; swapping two neighbours counts as one */
export function distance(a: string, b: string) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
  }
  return d[a.length][b.length]
}
/** l, I and 1 look the same in many fonts */
const looks = (w: string) => w.toLowerCase().replace(/[i1]/g, 'l')
export interface Guess { word: string; /** Only capitals or look-alike letters differ, and only one word fits */ sure: boolean }
/** The closest word, earlier words winning ties, or null when nothing is close */
export function closest(word: string, list: string[]): Guess | null {
  const same = [...new Set(list)].filter(x => x !== word && looks(x) === looks(word))
  if (same.length) { const exact = same.find(x => x.toLowerCase() === word.toLowerCase()); return { word: exact ?? same[0], sure: same.length === 1 } }
  const limit = Math.min(2, Math.floor(word.length / 3)); let best: string | null = null, least = limit + 1
  for (const x of list) { const n = distance(word.toLowerCase(), x.toLowerCase()); if (x !== word && n < least) { best = x; least = n } }
  return best ? { word: best, sure: false } : null
}
