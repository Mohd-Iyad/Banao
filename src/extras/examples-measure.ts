// Finished projects with the scale, the weather sensor, the one-wire thermometer, the screen with four lines and the light ring
import { h, plug, project, stand, u } from '../lessons/data/helpers'
import type { Example } from './examples'
import { LINES, rail } from './examples-gear'
import { beside } from './examples-more'

const scale: Example = {
  id: 'kitchen-scale', about: 'A kitchen scale that shows the weight and its price on a big screen.', tryThis: 'Put something on the scale with the slider. Then change PRICE.',
  project: project('Kitchen scale', `#include <HX711.h>
#include <LiquidCrystal_I2C.h>

HX711 scale;
LiquidCrystal_I2C lcd(0x27, 20, 4);
const float PRICE = 0.05;        // for one gram

void setup() {
  lcd.init();
  lcd.backlight();
  lcd.print("Kitchen scale");
  scale.begin(3, 2);             // DT and SCK
  scale.set_scale(430);          // so much counts one gram
  scale.tare();                  // empty is 0
}

void loop() {
  float grams = scale.get_units(2);
  lcd.setCursor(0, 1);
  lcd.print("Weight: ");
  lcd.print(grams, 0);
  lcd.print(" g    ");
  lcd.setCursor(0, 2);
  lcd.print("Price:  ");
  lcd.print(grams * PRICE);
  lcd.print("     ");
}
`, [stand('loadcell', 'scale1', [34, -3]), stand('lcd2004', 'lcd1', [34, 11])], [...LINES,
    rail('tn21', 24, 'scale1:GND', 28.2, 1, 25, 'black'), rail('tp22', 25, 'scale1:VCC', 29, 4, 26, 'red'), rail('tn23', 26, 'lcd1:GND', 29.8, 16, 27, 'black'), rail('tp24', 27, 'lcd1:VCC', 30.6, 17, 28, 'red'),
    beside('3', 22, 'scale1:DT', 32.2, 2, -2, 'green'), beside('2', 23, 'scale1:SCK', 31.4, 3, -1, 'violet'), beside('A4', 24, 'lcd1:SDA', 31.4, 18, 22, 'blue'), beside('A5', 25, 'lcd1:SCL', 32.2, 19, 23, 'yellow')]),
}

const station: Example = {
  id: 'weather-station', about: 'Temperature, damp air and air pressure, and what the weather will do.', tryThis: 'Lower the air pressure with its slider: bad weather comes.',
  project: project('Weather station', `#include <Adafruit_BME280.h>
#include <LiquidCrystal_I2C.h>

Adafruit_BME280 sensor;
LiquidCrystal_I2C lcd(0x27, 20, 4);

void setup() {
  lcd.init();
  lcd.backlight();
  sensor.begin(0x76);
}

void show(int line, const char *name, float number, const char *unit) {
  lcd.setCursor(0, line);
  lcd.print(name);
  lcd.print(number, 1);
  lcd.print(unit);
  lcd.print("   ");
}

void loop() {
  float pressure = sensor.readPressure() / 100;
  show(0, "Warm:  ", sensor.readTemperature(), " C");
  show(1, "Damp:  ", sensor.readHumidity(), " %");
  show(2, "Air:   ", pressure, " hPa");

  lcd.setCursor(0, 3);
  if (pressure < 1000) {
    lcd.print("Rain may come ");
  } else {
    lcd.print("Fine weather  ");
  }
  delay(500);
}
`, [plug('bme280', 'air1', ['g9', 'g8', 'g7', 'g6']), stand('lcd2004', 'lcd1', [34, 2])], [...LINES,
    [h('tp10'), h('j9'), 'red'], [h('tn7'), h('j8'), 'black'], rail('tn23', 26, 'lcd1:GND', 29.8, 7, 27, 'black'), rail('tp24', 27, 'lcd1:VCC', 30.6, 8, 28, 'red'),
    [u('A4'), h('j6'), 'blue'], [u('A5'), h('j7'), 'yellow'], rail('i6', 9, 'lcd1:SDA', 31.4, 9, 22, 'blue'), rail('i7', 10, 'lcd1:SCL', 32.2, 10, 23, 'yellow')]),
}

const ring: Example = {
  id: 'warm-ring', about: 'A ring of lights that fills up and turns red when it gets warm.', tryThis: 'Move the temperature slider. Then change 0 and 40 in map.',
  project: project('Ring thermometer', `#include <OneWire.h>
#include <DallasTemperature.h>
#include <Adafruit_NeoPixel.h>

OneWire wire(4);
DallasTemperature sensor(&wire);
Adafruit_NeoPixel ring(16, 6, NEO_GRB + NEO_KHZ800);

void setup() {
  sensor.begin();
  sensor.setResolution(9);      // rough, but fast
  ring.begin();
  ring.setBrightness(60);
}

void loop() {
  sensor.requestTemperatures();
  float warm = sensor.getTempCByIndex(0);
  int lights = constrain(map(warm, 0, 40, 0, 16), 0, 16);

  ring.clear();
  for (int i = 0; i < lights; i++) {
    ring.setPixelColor(i, ring.Color(i * 16, 0, 255 - i * 16));
  }
  ring.show();
}
`, [plug('ds18b20', 'heat1', ['g8', 'g7', 'g6']), stand('neoring', 'ring1', [34, 0])], [...LINES,
    [h('tp8'), h('j7'), 'red'], [h('tn5'), h('j6'), 'black'], [u('4'), h('j8'), 'yellow'],
    rail('tn23', 26, 'ring1:GND', 29.8, 7, 27, 'black'), rail('tp24', 27, 'ring1:5V', 30.6, 9, 28, 'red'), beside('6', 19, 'ring1:DIN', 32.2, 8, -1, 'green')]),
}

export const MEASURE_EXAMPLES: Example[] = [scale, station, ring]
