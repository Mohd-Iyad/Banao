// Libraries for the servo board, the measuring board and the phone screen, for every board.
// Written for Banao with the names people know from the real ones.

const SERVOS = `#pragma once
#include <Arduino.h>
#include <Wire.h>
#define PCA9685_I2C_ADDRESS 0x40
#define FREQUENCY_OSCILLATOR 25000000
class Adafruit_PWMServoDriver {
  TwoWire *w; uint8_t at; uint32_t clock = FREQUENCY_OSCILLATOR;
  void put(uint8_t r, uint8_t v) { w->beginTransmission(at); w->write(r); w->write(v); w->endTransmission(); }
  uint8_t get(uint8_t r) { w->beginTransmission(at); w->write(r); w->endTransmission(); w->requestFrom(at, (uint8_t)1); return w->read(); }
public:
  Adafruit_PWMServoDriver(uint8_t address = 0x40) : w(&Wire), at(address) {}
  Adafruit_PWMServoDriver(uint8_t address, TwoWire &wire) : w(&wire), at(address) {}
  bool begin(uint8_t speed = 0) { (void)speed; w->begin(); reset(); setPWMFreq(1000); return true; }
  void reset() { put(0, 0x80); delay(10); }
  void sleep() { put(0, get(0) | 0x10); delay(5); } void wakeup() { put(0, get(0) & ~0x10); }
  void setPWMFreq(float hz) {
    hz = constrain(hz, 1.0f, 3500.0f); float n = clock / (hz * 4096.0f) + 0.5f - 1; uint8_t speed = n < 3 ? 3 : n > 255 ? 255 : (uint8_t)n, old = get(0);
    put(0, (old & ~0x80) | 0x10); put(0xFE, speed); put(0, old); delay(5); put(0, old | 0xA0);
  }
  void setOutputMode(bool strong) { uint8_t m = get(1); put(1, strong ? m | 4 : m & ~4); }
  uint8_t readPrescale() { return get(0xFE); }
  uint16_t getPWM(uint8_t n, bool off = false) { uint8_t r = 6 + 4 * n + (off ? 2 : 0), a = get(r); return a | get(r + 1) << 8; }
  uint8_t setPWM(uint8_t n, uint16_t on, uint16_t off) { w->beginTransmission(at); w->write((uint8_t)(6 + 4 * n)); w->write((uint8_t)on); w->write((uint8_t)(on >> 8)); w->write((uint8_t)off); w->write((uint8_t)(off >> 8)); return w->endTransmission(); }
  void setPin(uint8_t n, uint16_t v, bool other = false) { if (v > 4095) v = 4095; if (other) v = 4095 - v; if (v == 4095) setPWM(n, 4096, 0); else if (v == 0) setPWM(n, 0, 4096); else setPWM(n, 0, v); }
  void writeMicroseconds(uint8_t n, uint16_t us) { float one = 1000000.0f * (readPrescale() + 1) / clock; setPWM(n, 0, us / one); }
  void setOscillatorFrequency(uint32_t hz) { clock = hz; } uint32_t getOscillatorFrequency() { return clock; }
};
`
const MEASURE = `#pragma once
#include <Arduino.h>
#include <Wire.h>
#define ADS1X15_ADDRESS 0x48
#define ADS1X15_REG_CONFIG_MUX_DIFF_0_1 0x0000
#define ADS1X15_REG_CONFIG_MUX_DIFF_0_3 0x1000
#define ADS1X15_REG_CONFIG_MUX_DIFF_1_3 0x2000
#define ADS1X15_REG_CONFIG_MUX_DIFF_2_3 0x3000
#define ADS1X15_REG_CONFIG_MUX_SINGLE_0 0x4000
#define ADS1X15_REG_CONFIG_MUX_SINGLE_1 0x5000
#define ADS1X15_REG_CONFIG_MUX_SINGLE_2 0x6000
#define ADS1X15_REG_CONFIG_MUX_SINGLE_3 0x7000
#define RATE_ADS1115_8SPS 0x0000
#define RATE_ADS1115_16SPS 0x0020
#define RATE_ADS1115_32SPS 0x0040
#define RATE_ADS1115_64SPS 0x0060
#define RATE_ADS1115_128SPS 0x0080
#define RATE_ADS1115_250SPS 0x00A0
#define RATE_ADS1115_475SPS 0x00C0
#define RATE_ADS1115_860SPS 0x00E0
typedef enum { GAIN_TWOTHIRDS = 0x0000, GAIN_ONE = 0x0200, GAIN_TWO = 0x0400, GAIN_FOUR = 0x0600, GAIN_EIGHT = 0x0800, GAIN_SIXTEEN = 0x0A00 } adsGain_t;
class Adafruit_ADS1X15 {
protected:
  TwoWire *w = &Wire; uint8_t at = 0x48, shift = 0; adsGain_t gain = GAIN_TWOTHIRDS; uint16_t rate = 0x0080;
  void put(uint8_t r, uint16_t v) { w->beginTransmission(at); w->write(r); w->write((uint8_t)(v >> 8)); w->write((uint8_t)v); w->endTransmission(); }
  uint16_t get(uint8_t r) { w->beginTransmission(at); w->write(r); w->endTransmission(); w->requestFrom(at, (uint8_t)2); uint16_t v = w->read() << 8; return v | (uint8_t)w->read(); }
  int16_t once(uint16_t which) { startADCReading(which, false); while (!conversionComplete()) yield(); return getLastConversionResults(); }
public:
  bool begin(uint8_t address = 0x48, TwoWire *wire = &Wire) { at = address; w = wire; w->begin(); w->beginTransmission(at); return w->endTransmission() == 0; }
  void setGain(adsGain_t g) { gain = g; } adsGain_t getGain() { return gain; } void setDataRate(uint16_t r) { rate = r; } uint16_t getDataRate() { return rate; }
  void startADCReading(uint16_t which, bool on) { put(1, 0x8003 | which | gain | rate | (on ? 0 : 0x0100)); }
  bool conversionComplete() { return get(1) & 0x8000; }
  int16_t getLastConversionResults() { return (int16_t)get(0) >> shift; }
  int16_t readADC_SingleEnded(uint8_t n) { return n > 3 ? 0 : once(0x4000 + n * 0x1000); }
  int16_t readADC_Differential_0_1() { return once(0); } int16_t readADC_Differential_0_3() { return once(0x1000); } int16_t readADC_Differential_1_3() { return once(0x2000); } int16_t readADC_Differential_2_3() { return once(0x3000); }
  float computeVolts(int16_t n) { float full = gain == GAIN_TWOTHIRDS ? 6.144f : gain == GAIN_ONE ? 4.096f : gain == GAIN_TWO ? 2.048f : gain == GAIN_FOUR ? 1.024f : gain == GAIN_EIGHT ? 0.512f : 0.256f; return n * (full / (32768 >> shift)); }
};
class Adafruit_ADS1115 : public Adafruit_ADS1X15 {};
class Adafruit_ADS1015 : public Adafruit_ADS1X15 { public: Adafruit_ADS1015() { shift = 4; } };
`
const PHONE = `#pragma once
#include <Arduino.h>
#include <SPI.h>
#include <Adafruit_GFX.h>
#define LCDWIDTH 84
#define LCDHEIGHT 48
#ifndef BLACK
#define BLACK 1
#define WHITE 0
#endif
class Adafruit_PCD8544 : public Adafruit_GFX {
  int8_t din, clk, dc, ce, rst; bool hard; uint8_t buffer[504], ink = 40, bias = 4;
  void send(uint8_t v) { if (hard) SPI.transfer(v); else shiftOut(din, clk, MSBFIRST, v); }
public:
  Adafruit_PCD8544(int8_t sclk, int8_t data, int8_t d, int8_t cs, int8_t r) : Adafruit_GFX(84, 48), din(data), clk(sclk), dc(d), ce(cs), rst(r), hard(false) { clearDisplay(); }
  Adafruit_PCD8544(int8_t sclk, int8_t data, int8_t d, int8_t r) : Adafruit_GFX(84, 48), din(data), clk(sclk), dc(d), ce(-1), rst(r), hard(false) { clearDisplay(); }
  Adafruit_PCD8544(int8_t d, int8_t cs, int8_t r, SPIClass * = &SPI) : Adafruit_GFX(84, 48), din(-1), clk(-1), dc(d), ce(cs), rst(r), hard(true) { clearDisplay(); }
  void command(uint8_t c) { digitalWrite(dc, LOW); if (ce >= 0) digitalWrite(ce, LOW); send(c); if (ce >= 0) digitalWrite(ce, HIGH); }
  void data(uint8_t v) { digitalWrite(dc, HIGH); if (ce >= 0) digitalWrite(ce, LOW); send(v); if (ce >= 0) digitalWrite(ce, HIGH); }
  bool begin(uint8_t contrast = 40, uint8_t b = 4) {
    if (hard) SPI.begin(); else { pinMode(din, OUTPUT); pinMode(clk, OUTPUT); }
    pinMode(dc, OUTPUT); if (ce >= 0) { pinMode(ce, OUTPUT); digitalWrite(ce, HIGH); }
    if (rst >= 0) { pinMode(rst, OUTPUT); digitalWrite(rst, LOW); delay(10); digitalWrite(rst, HIGH); }
    bias = b; setBias(b); setContrast(contrast); command(0x20); command(0x0C); display(); return true;
  }
  void setContrast(uint8_t v) { ink = v > 127 ? 127 : v; command(0x21); command(0x80 | ink); command(0x20); } uint8_t getContrast() { return ink; }
  void setBias(uint8_t v) { bias = v > 7 ? 7 : v; command(0x21); command(0x10 | bias); command(0x20); } uint8_t getBias() { return bias; }
  void invertDisplay(bool on) { command(0x20); command(on ? 0x0D : 0x0C); }
  void clearDisplay() { memset(buffer, 0, sizeof buffer); cursor_x = cursor_y = 0; }
  uint8_t *getBuffer() { return buffer; }
  void drawPixel(int16_t x, int16_t y, uint16_t c) {
    if (x < 0 || y < 0 || x >= _width || y >= _height) return;
    if (rotation & 1) swap(x, y);
    if (rotation == 1 || rotation == 2) x = 83 - x;
    if (rotation >= 2) y = 47 - y;
    uint8_t *p = buffer + x + (y >> 3) * 84, bit = 1 << (y & 7); if (c) *p |= bit; else *p &= ~bit;
  }
  bool getPixel(int8_t x, int8_t y) { return x >= 0 && y >= 0 && x < 84 && y < 48 && (buffer[x + (y >> 3) * 84] >> (y & 7) & 1); }
  void display() {
    for (uint8_t r = 0; r < 6; r++) {
      command(0x40 | r); command(0x80); digitalWrite(dc, HIGH); if (ce >= 0) digitalWrite(ce, LOW);
      for (uint8_t i = 0; i < 84; i++) send(buffer[r * 84 + i]);
      if (ce >= 0) digitalWrite(ce, HIGH);
    }
  }
};
`

/** The files of these libraries that the code asks for */
export const driverHeaders = (code: string): Record<string, string> => ({
  ...(/Adafruit_PWMServoDriver/.test(code) ? { 'Adafruit_PWMServoDriver.h': SERVOS } : {}), ...(/Adafruit_ADS1[X01]15/.test(code) ? { 'Adafruit_ADS1X15.h': MEASURE } : {}), ...(/Adafruit_PCD8544/.test(code) ? { 'Adafruit_PCD8544.h': PHONE } : {}),
})
