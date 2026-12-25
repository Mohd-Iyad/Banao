// Libraries for the one-wire thermometer, the weather sensor, the light meter, the current meter, the scale and the GPS, for every board.
// Written for Banao with the names people know from the real ones.

const WIRE = `#pragma once
#include <Arduino.h>
class OneWire {
  uint8_t pin, rom[8], last; bool ended;
  void low() { digitalWrite(pin, LOW); pinMode(pin, OUTPUT); } void let() { pinMode(pin, INPUT); }
public:
  OneWire() : pin(0) {} OneWire(uint8_t p) { begin(p); }
  void begin(uint8_t p) { pin = p; pinMode(pin, INPUT); reset_search(); }
  uint8_t reset() {
    let(); uint8_t tries = 125; while (!digitalRead(pin)) { if (--tries == 0) return 0; delayMicroseconds(2); }
    low(); delayMicroseconds(480); noInterrupts(); let(); delayMicroseconds(70); uint8_t there = !digitalRead(pin); interrupts(); delayMicroseconds(410); return there;
  }
  void write_bit(uint8_t v) { noInterrupts(); low(); if (v & 1) { delayMicroseconds(3); let(); interrupts(); delayMicroseconds(60); } else { delayMicroseconds(62); let(); interrupts(); delayMicroseconds(5); } }
  uint8_t read_bit() { noInterrupts(); low(); let(); delayMicroseconds(5); uint8_t v = digitalRead(pin); interrupts(); delayMicroseconds(55); return v; }
  void write(uint8_t v, uint8_t power = 0) { (void)power; for (uint8_t i = 0; i < 8; i++) write_bit(v >> i & 1); }
  void write_bytes(const uint8_t *b, uint16_t n, bool power = 0) { (void)power; while (n--) write(*b++); }
  uint8_t read() { uint8_t v = 0; for (uint8_t i = 0; i < 8; i++) if (read_bit()) v |= 1 << i; return v; }
  void read_bytes(uint8_t *b, uint16_t n) { while (n--) *b++ = read(); }
  void select(const uint8_t *r) { write(0x55); for (uint8_t i = 0; i < 8; i++) write(r[i]); }
  void skip() { write(0xCC); } void depower() { let(); }
  void reset_search() { last = 0; ended = false; memset(rom, 0, 8); }
  /** Finds the next sensor on the wire. Where two of them differ, it takes 1 the last time it took 0. */
  bool search(uint8_t *to, bool normal = true) {
    if (ended || !reset()) { reset_search(); return false; }
    write(normal ? 0xF0 : 0xEC); uint8_t zero = 0;
    for (uint8_t n = 1; n <= 64; n++) {
      uint8_t &b = rom[(n - 1) >> 3], m = 1 << ((n - 1) & 7), one = read_bit(), other = read_bit(), go;
      if (one && other) { reset_search(); return false; }
      if (one != other) go = one; else { go = n < last ? (b & m) != 0 : n == last; if (!go) zero = n; }
      if (go) b |= m; else b &= ~m;
      write_bit(go);
    }
    last = zero; ended = !last; if (!rom[0]) { reset_search(); return false; }
    memcpy(to, rom, 8); return true;
  }
  static uint8_t crc8(const uint8_t *b, uint8_t n) { uint8_t c = 0; while (n--) { uint8_t v = *b++; for (uint8_t i = 0; i < 8; i++) { uint8_t mix = (c ^ v) & 1; c >>= 1; if (mix) c ^= 0x8C; v >>= 1; } } return c; }
};
`
const DALLAS = `#pragma once
#include <OneWire.h>
#define DEVICE_DISCONNECTED_C -127
#define DEVICE_DISCONNECTED_F -196.6
#define DEVICE_DISCONNECTED_RAW -7040
typedef uint8_t DeviceAddress[8];
class DallasTemperature {
  OneWire *w; uint8_t n = 0, bits = 12; bool waits = true;
  void set(const uint8_t *a, uint8_t r) { w->reset(); w->select(a); w->write(0x4E); w->write(0x4B); w->write(0x46); w->write(((r - 9) << 5) | 0x1F); }
public:
  struct request_t { bool result; unsigned long timestamp; operator bool() { return result; } };
  DallasTemperature() : w(0) {} DallasTemperature(OneWire *wire) : w(wire) {}
  void setOneWire(OneWire *wire) { w = wire; }
  static bool validAddress(const uint8_t *a) { return OneWire::crc8(a, 7) == a[7]; }
  static bool validFamily(const uint8_t *a) { return a[0] == 0x28 || a[0] == 0x10 || a[0] == 0x22; }
  void begin() { DeviceAddress a; n = 0; if (!w) return; w->reset_search(); while (w->search(a)) if (validAddress(a) && validFamily(a)) n++; }
  uint8_t getDeviceCount() { return n; } uint8_t getDS18Count() { return n; }
  bool getAddress(uint8_t *a, uint8_t at) { w->reset_search(); for (uint8_t i = 0; w->search(a); i++) if (i == at) return validAddress(a); return false; }
  bool isConnected(const uint8_t *a) { uint8_t p[9]; return isConnected(a, p); }
  bool isConnected(const uint8_t *a, uint8_t *p) { bool all = true; if (!w->reset()) return false; w->select(a); w->write(0xBE); for (uint8_t i = 0; i < 9; i++) { p[i] = w->read(); if (p[i]) all = false; } return !all && OneWire::crc8(p, 8) == p[8]; }
  uint8_t getResolution() { return bits; } uint8_t getResolution(const uint8_t *a) { uint8_t p[9]; return isConnected(a, p) ? (p[4] >> 5 & 3) + 9 : 0; }
  void setResolution(uint8_t r) { bits = constrain(r, 9, 12); DeviceAddress a; for (uint8_t i = 0; i < n; i++) if (getAddress(a, i)) set(a, bits); }
  bool setResolution(const uint8_t *a, uint8_t r, bool = false) { r = constrain(r, 9, 12); if (!isConnected(a)) return false; set(a, r); if (r > bits) bits = r; return true; }
  void setWaitForConversion(bool on) { waits = on; } bool getWaitForConversion() { return waits; } void setCheckForConversion(bool) {}
  uint16_t millisToWaitForConversion(uint8_t r) { return r == 9 ? 94 : r == 10 ? 188 : r == 11 ? 375 : 750; } uint16_t millisToWaitForConversion() { return millisToWaitForConversion(bits); }
  bool isConversionComplete() { return w->read_bit() == 1; }
  bool isParasitePowerMode() { return false; }
  request_t wait(bool ok) { request_t r = {ok, millis()}; if (waits) while (!isConversionComplete() && millis() - r.timestamp < millisToWaitForConversion()) yield(); return r; }
  request_t requestTemperatures() { bool ok = w->reset(); w->skip(); w->write(0x44); return wait(ok); }
  request_t requestTemperaturesByAddress(const uint8_t *a) { bool ok = w->reset(); w->select(a); w->write(0x44); return wait(ok); }
  request_t requestTemperaturesByIndex(uint8_t i) { DeviceAddress a; if (!getAddress(a, i)) return {false, millis()}; return requestTemperaturesByAddress(a); }
  int32_t getTemp(const uint8_t *a, byte tries = 0) { uint8_t p[9]; do if (isConnected(a, p)) return (int32_t)(int16_t)(p[1] << 8 | p[0]) * 8; while (tries--); return DEVICE_DISCONNECTED_RAW; }
  static float rawToCelsius(int32_t r) { return r <= DEVICE_DISCONNECTED_RAW ? DEVICE_DISCONNECTED_C : r / 128.0f; } static float toFahrenheit(float c) { return c * 1.8f + 32; } static float toCelsius(float f) { return (f - 32) / 1.8f; }
  static float rawToFahrenheit(int32_t r) { return r <= DEVICE_DISCONNECTED_RAW ? DEVICE_DISCONNECTED_F : toFahrenheit(r / 128.0f); }
  float getTempC(const uint8_t *a, byte tries = 0) { return rawToCelsius(getTemp(a, tries)); } float getTempF(const uint8_t *a, byte tries = 0) { return rawToFahrenheit(getTemp(a, tries)); }
  float getTempCByIndex(uint8_t i) { DeviceAddress a; return getAddress(a, i) ? getTempC(a) : DEVICE_DISCONNECTED_C; } float getTempFByIndex(uint8_t i) { DeviceAddress a; return getAddress(a, i) ? getTempF(a) : DEVICE_DISCONNECTED_F; }
};
`
/** Both weather sensors work the same way, but one cannot feel how damp the air is */
const WEATHER = `#pragma once
#include <Arduino.h>
#include <Wire.h>
class BzWeather {
public:
  enum sensor_sampling { SAMPLING_NONE = 0, SAMPLING_X1 = 1, SAMPLING_X2 = 2, SAMPLING_X4 = 3, SAMPLING_X8 = 4, SAMPLING_X16 = 5 };
  enum sensor_mode { MODE_SLEEP = 0, MODE_FORCED = 1, MODE_NORMAL = 3, MODE_SOFT_RESET_CODE = 0xB6 };
  enum sensor_filter { FILTER_OFF = 0, FILTER_X2 = 1, FILTER_X4 = 2, FILTER_X8 = 3, FILTER_X16 = 4 };
protected:
  TwoWire *w; uint8_t at = 0x76, mode = 3, id = 0; uint16_t T1, P1; int16_t T2, T3, P[8], H2, H4, H5; uint8_t H1, H3; int8_t H6; int32_t fine = 0;
  void put(uint8_t r, uint8_t v) { w->beginTransmission(at); w->write(r); w->write(v); w->endTransmission(); }
  void get(uint8_t r, uint8_t *b, uint8_t n) { w->beginTransmission(at); w->write(r); w->endTransmission(); w->requestFrom(at, n); while (n--) *b++ = w->read(); }
  uint8_t get(uint8_t r) { uint8_t v; get(r, &v, 1); return v; } uint16_t two(uint8_t r) { uint8_t b[2]; get(r, b, 2); return b[1] << 8 | b[0]; }
  int32_t three(uint8_t r) { uint8_t b[3]; get(r, b, 3); return (int32_t)b[0] << 12 | (int32_t)b[1] << 4 | b[2] >> 4; }
  bool start(uint8_t address, TwoWire *wire, uint8_t want) {
    at = address; w = wire; w->begin(); id = get(0xD0); if (id != want) return false;
    put(0xE0, 0xB6); delay(10); T1 = two(0x88); T2 = two(0x8A); T3 = two(0x8C); P1 = two(0x8E); for (uint8_t i = 0; i < 8; i++) P[i] = two(0x90 + i * 2);
    if (id == 0x60) { H1 = get(0xA1); H2 = two(0xE1); H3 = get(0xE3); H4 = (int8_t)get(0xE4) * 16 | (get(0xE5) & 15); H5 = (int8_t)get(0xE6) * 16 | get(0xE5) >> 4; H6 = get(0xE7); }
    return true;
  }
  void sampling(uint8_t m, uint8_t t, uint8_t p, uint8_t h, uint8_t f, uint8_t s) { mode = m; put(0xF4, 0); if (id == 0x60) put(0xF2, h); put(0xF5, s << 5 | f << 2); put(0xF4, t << 5 | p << 2 | m); }
public:
  float readTemperature() {
    int32_t a = three(0xFA); if (a == 0x80000) return NAN;
    int32_t x = ((((a >> 3) - ((int32_t)T1 << 1))) * (int32_t)T2) >> 11, y = (a >> 4) - (int32_t)T1; y = (((y * y) >> 12) * (int32_t)T3) >> 14; fine = x + y; return ((fine * 5 + 128) >> 8) / 100.0f;
  }
  float readPressure() {
    readTemperature(); int32_t a = three(0xF7); if (a == 0x80000) return NAN;
    int64_t x = (int64_t)fine - 128000, y = x * x * P[4]; y += (x * P[3]) << 17; y += (int64_t)P[2] << 35; x = ((x * x * P[1]) >> 8) + ((x * P[0]) << 12); x = ((((int64_t)1 << 47) + x) * P1) >> 33; if (!x) return 0;
    int64_t p = 1048576 - a; p = (((p << 31) - y) * 3125) / x; x = ((int64_t)P[7] * (p >> 13) * (p >> 13)) >> 25; y = ((int64_t)P[6] * p) >> 19; p = ((p + x + y) >> 8) + ((int64_t)P[5] << 4); return (int32_t)p / 256.0f;
  }
  float readAltitude(float sea = 1013.25) { return 44330 * (1 - pow(readPressure() / 100 / sea, 0.1903)); }
  float seaLevelForAltitude(float up, float hpa) { return hpa / pow(1 - up / 44330, 5.255); }
  bool takeForcedMeasurement() { if (mode != 1) return false; put(0xF4, get(0xF4) | 1); uint32_t t = millis(); delay(1); while (get(0xF3) & 8) { if (millis() - t > 2000) return false; delay(1); } return true; }
  uint32_t sensorID() { return id; } uint8_t getStatus() { return get(0xF3); } void reset() { put(0xE0, 0xB6); }
};
`
const BME = `#pragma once
#include <bzWeather.h>
#define BME280_ADDRESS 0x77
#define BME280_ADDRESS_ALTERNATE 0x76
class Adafruit_BME280 : public BzWeather {
public:
  enum standby_duration { STANDBY_MS_0_5 = 0, STANDBY_MS_62_5 = 1, STANDBY_MS_125 = 2, STANDBY_MS_250 = 3, STANDBY_MS_500 = 4, STANDBY_MS_1000 = 5, STANDBY_MS_10 = 6, STANDBY_MS_20 = 7 };
  bool begin(uint8_t address = 0x77, TwoWire *wire = &Wire) { if (!start(address, wire, 0x60)) return false; setSampling(); delay(100); return true; }
  void setSampling(sensor_mode m = MODE_NORMAL, sensor_sampling t = SAMPLING_X16, sensor_sampling p = SAMPLING_X16, sensor_sampling h = SAMPLING_X16, sensor_filter f = FILTER_OFF, standby_duration s = STANDBY_MS_0_5) { sampling(m, t, p, h, f, s); }
  float readHumidity() {
    readTemperature(); uint8_t b[2]; get(0xFD, b, 2); int32_t a = (int32_t)b[0] << 8 | b[1]; if (a == 0x8000) return NAN;
    int32_t v = fine - 76800; v = (((((a << 14) - ((int32_t)H4 << 20) - ((int32_t)H5 * v)) + 16384) >> 15) * (((((((v * (int32_t)H6) >> 10) * (((v * (int32_t)H3) >> 11) + 32768)) >> 10) + 2097152) * (int32_t)H2 + 8192) >> 14));
    v -= (((((v >> 15) * (v >> 15)) >> 7) * (int32_t)H1) >> 4); v = v < 0 ? 0 : v > 419430400 ? 419430400 : v; return (uint32_t)(v >> 12) / 1024.0f;
  }
};
`
const BMP = `#pragma once
#include <bzWeather.h>
#define BMP280_ADDRESS 0x77
#define BMP280_ADDRESS_ALT 0x76
#define BMP280_CHIPID 0x58
class Adafruit_BMP280 : public BzWeather {
public:
  enum standby_duration { STANDBY_MS_1 = 0, STANDBY_MS_63 = 1, STANDBY_MS_125 = 2, STANDBY_MS_250 = 3, STANDBY_MS_500 = 4, STANDBY_MS_1000 = 5, STANDBY_MS_2000 = 6, STANDBY_MS_4000 = 7 };
  Adafruit_BMP280(TwoWire *wire = &Wire) { w = wire; }
  bool begin(uint8_t address = 0x77, uint8_t chip = 0x58) { if (!start(address, w, chip)) return false; setSampling(); delay(100); return true; }
  void setSampling(sensor_mode m = MODE_NORMAL, sensor_sampling t = SAMPLING_X16, sensor_sampling p = SAMPLING_X16, sensor_filter f = FILTER_OFF, standby_duration s = STANDBY_MS_1) { sampling(m, t, p, 0, f, s); }
};
`
const SCALE = `#pragma once
#include <Arduino.h>
class HX711 {
  uint8_t dt, sck, pulses = 1; long zero = 0; float each = 1;
public:
  void begin(byte d, byte s, byte gain = 128) { dt = d; sck = s; pinMode(sck, OUTPUT); pinMode(dt, INPUT); set_gain(gain); }
  void set_gain(byte gain = 128) { pulses = gain == 64 ? 3 : gain == 32 ? 2 : 1; }
  bool is_ready() { return digitalRead(dt) == LOW; }
  void wait_ready(unsigned long ms = 0) { while (!is_ready()) delay(ms); }
  bool wait_ready_retry(int tries = 3, unsigned long ms = 0) { while (tries-- > 0) { if (is_ready()) return true; delay(ms); } return false; }
  bool wait_ready_timeout(unsigned long most = 1000, unsigned long ms = 0) { unsigned long t = millis(); while (millis() - t < most) { if (is_ready()) return true; delay(ms); } return false; }
  long read() {
    wait_ready(); unsigned long v = 0; noInterrupts();
    for (uint8_t i = 0; i < 24 + pulses; i++) { digitalWrite(sck, HIGH); delayMicroseconds(1); if (i < 24) v = v << 1 | digitalRead(dt); digitalWrite(sck, LOW); delayMicroseconds(1); }
    interrupts(); if (v & 0x800000UL) v |= 0xFF000000UL; return (int32_t)v;
  }
  long read_average(byte n = 10) { long all = 0; for (byte i = 0; i < n; i++) { all += read(); delay(0); } return all / n; }
  double get_value(byte n = 1) { return read_average(n) - zero; } float get_units(byte n = 1) { return get_value(n) / each; }
  void tare(byte n = 10) { zero = read_average(n); } void set_scale(float s = 1) { each = s; } float get_scale() { return each; } void set_offset(long o = 0) { zero = o; } long get_offset() { return zero; }
  void power_down() { digitalWrite(sck, LOW); digitalWrite(sck, HIGH); delayMicroseconds(64); } void power_up() { digitalWrite(sck, LOW); }
};
`
const LUX = `#pragma once
#include <Arduino.h>
#include <Wire.h>
class BH1750 {
public:
  enum Mode { UNCONFIGURED = 0, CONTINUOUS_HIGH_RES_MODE = 0x10, CONTINUOUS_HIGH_RES_MODE_2 = 0x11, CONTINUOUS_LOW_RES_MODE = 0x13, ONE_TIME_HIGH_RES_MODE = 0x20, ONE_TIME_HIGH_RES_MODE_2 = 0x21, ONE_TIME_LOW_RES_MODE = 0x23 };
private:
  byte at, mt = 69; Mode mode = UNCONFIGURED; TwoWire *w = &Wire; unsigned long since = 0;
  bool put(uint8_t v) { w->beginTransmission(at); w->write(v); return w->endTransmission() == 0; }
public:
  BH1750(byte address = 0x23) : at(address) {}
  bool begin(Mode m = CONTINUOUS_HIGH_RES_MODE, byte address = 0x23, TwoWire *wire = 0) { if (address) at = address; /* as in the real one: without an address here it goes back to 0x23 */ if (wire) w = wire; return configure(m) && setMTreg(69); }
  bool configure(Mode m) { mode = m; since = millis(); return m != UNCONFIGURED && put(m); }
  bool setMTreg(byte v) { if (v < 31 || v > 254 || !put(0x40 | v >> 5) || !put(0x60 | (v & 31)) || !put(mode)) return false; mt = v; since = millis(); return true; }
  bool measurementReady(bool most = false) { return millis() - since >= ((mode & 15) == 3 ? (most ? 24UL : 16UL) : (most ? 180UL : 120UL)) * mt / 69; }
  float readLightLevel() {
    if (mode == UNCONFIGURED) return -2; if (w->requestFrom(at, (uint8_t)2) != 2) return -1;
    uint16_t v = w->read() << 8; v |= w->read(); since = millis(); float lux = v * (69.0f / mt) / 1.2f; return (mode & 15) == 1 ? lux / 2 : lux;
  }
};
`
const INA = `#pragma once
#include <Arduino.h>
#include <Wire.h>
#define INA219_ADDRESS 0x40
class Adafruit_INA219 {
  uint8_t at; TwoWire *w = &Wire; bool ok = true; uint16_t cal = 4096; float per = 10, watt = 2;
  void put(uint8_t r, uint16_t v) { w->beginTransmission(at); w->write(r); w->write(v >> 8); w->write(v & 255); ok = w->endTransmission() == 0; }
  uint16_t get(uint8_t r) { w->beginTransmission(at); w->write(r); ok = w->endTransmission() == 0; if (w->requestFrom(at, (uint8_t)2) != 2) { ok = false; return 0; } uint16_t v = w->read() << 8; return v | w->read(); }
  void set(uint16_t c, float a, float p, uint16_t config) { cal = c; per = a; watt = p; put(5, cal); put(0, config); }
public:
  Adafruit_INA219(uint8_t address = INA219_ADDRESS) : at(address) {}
  bool begin(TwoWire *wire = &Wire) { w = wire; w->begin(); w->beginTransmission(at); if (w->endTransmission()) return false; setCalibration_32V_2A(); return ok; }
  void setCalibration_32V_2A() { set(4096, 10, 2, 0x399F); } void setCalibration_32V_1A() { set(10240, 25, 0.8f, 0x399F); } void setCalibration_16V_400mA() { set(8192, 20, 1, 0x019F); }
  float getBusVoltage_V() { return (int16_t)((get(2) >> 3) * 4) * 0.001f; } float getShuntVoltage_mV() { return (int16_t)get(1) * 0.01f; }
  float getCurrent_mA() { put(5, cal); return (int16_t)get(4) / per; } float getPower_mW() { put(5, cal); return (int16_t)get(3) * watt; }
  void powerSave(bool on) { uint16_t c = get(0); put(0, on ? c & ~7 : c | 7); } bool success() { return ok; }
};
`
const GPS = `#pragma once
#include <Arduino.h>
#define _GPS_VERSION "1.0.3"
#define _GPS_MPH_PER_KNOT 1.15077945
#define _GPS_KMPH_PER_KNOT 1.852
struct RawDegrees { uint16_t deg = 0; uint32_t billionths = 0; bool negative = false; };
class BzGpsItem {
protected:
  bool valid = false, fresh = false; uint32_t at = 0;
  void mark() { valid = fresh = true; at = millis(); }
public:
  bool isValid() const { return valid; } bool isUpdated() const { return fresh; } uint32_t age() const { return valid ? millis() - at : 0xFFFFFFFFUL; }
};
class TinyGPSLocation : public BzGpsItem {
  RawDegrees la, ln; friend class TinyGPSPlus;
  void set(const RawDegrees &a, const RawDegrees &b) { la = a; ln = b; mark(); }
  static double full(const RawDegrees &r) { double v = r.deg + r.billionths / 1000000000.0; return r.negative ? -v : v; }
public:
  const RawDegrees &rawLat() { fresh = false; return la; } const RawDegrees &rawLng() { fresh = false; return ln; }
  double lat() { fresh = false; return full(la); } double lng() { fresh = false; return full(ln); }
};
class TinyGPSInteger : public BzGpsItem { protected: uint32_t v = 0; friend class TinyGPSPlus; void set(uint32_t n) { v = n; mark(); } public: uint32_t value() { fresh = false; return v; } };
class TinyGPSDecimal : public BzGpsItem { protected: int32_t v = 0; friend class TinyGPSPlus; void set(int32_t n) { v = n; mark(); } public: int32_t value() { fresh = false; return v; } };
struct TinyGPSDate : TinyGPSInteger { uint16_t year() { return value() % 100 + 2000; } uint8_t month() { return value() / 100 % 100; } uint8_t day() { return value() / 10000; } };
struct TinyGPSTime : TinyGPSInteger { uint8_t hour() { return value() / 1000000; } uint8_t minute() { return value() / 10000 % 100; } uint8_t second() { return value() / 100 % 100; } uint8_t centisecond() { return value() % 100; } };
struct TinyGPSSpeed : TinyGPSDecimal { double knots() { return value() / 100.0; } double mph() { return _GPS_MPH_PER_KNOT * value() / 100.0; } double mps() { return 0.51444444 * value() / 100.0; } double kmph() { return _GPS_KMPH_PER_KNOT * value() / 100.0; } };
struct TinyGPSCourse : TinyGPSDecimal { double deg() { return value() / 100.0; } };
struct TinyGPSAltitude : TinyGPSDecimal { double meters() { return value() / 100.0; } double kilometers() { return value() / 100000.0; } double miles() { return 0.00062137112 * value() / 100.0; } double feet() { return 3.2808399 * value() / 100.0; } };
struct TinyGPSHDOP : TinyGPSDecimal { double hdop() { return value() / 100.0; } };
class TinyGPSPlus {
  char word[15]; uint8_t n = 0, place = 0, kind = 0, sum = 0; bool check = false, fix = false; uint32_t seen = 0, good = 0, bad = 0, fixes = 0;
  RawDegrees la, ln; uint32_t t = 0, d = 0, sats = 0; int32_t kn = 0, dir = 0, up = 0, hd = 0; bool has[7];
  static int32_t hundredths(const char *p) { bool minus = *p == '-'; if (minus) p++; int32_t v = 100 * atol(p); while (isdigit(*p)) p++; if (*p == '.' && isdigit(p[1])) { v += 10 * (p[1] - '0'); if (isdigit(p[2])) v += p[2] - '0'; } return minus ? -v : v; }
  static void angle(const char *p, RawDegrees &r) { uint32_t left = atol(p); uint16_t min = left % 100; uint32_t many = 10000000UL, tenM = min * many; r.deg = left / 100; while (isdigit(*p)) p++; if (*p == '.') while (isdigit(*++p)) { many /= 10; tenM += (*p - '0') * many; } r.billionths = (5 * tenM + 1) / 3; r.negative = false; }
  static uint8_t hex(char c) { return c >= 'a' ? c - 'a' + 10 : c >= 'A' ? c - 'A' + 10 : c - '0'; }
  bool finish() {
    if (hex(word[0]) * 16 + hex(word[1]) != sum) { bad++; return false; }
    good++; if (fix) fixes++;
    if (kind == 1) { if (has[0]) time.set(t); if (has[1]) date.set(d); if (fix) { location.set(la, ln); if (has[2]) speed.set(kn); if (has[3]) course.set(dir); } }
    if (kind == 2) { if (has[0]) time.set(t); if (fix) { location.set(la, ln); altitude.set(up); } if (has[4]) satellites.set(sats); if (has[5]) hdop.set(hd); }
    return kind;
  }
  bool term() {
    word[n] = 0; if (check) return finish();
    if (place == 0) { const char *q = word + (n > 2 ? 2 : 0); kind = !strcmp(q, "RMC") ? 1 : !strcmp(q, "GGA") ? 2 : 0; return false; }
    if (!kind || !n) return false;
    uint8_t p = kind == 1 ? place : place == 1 ? 1 : place < 6 ? place + 1 : place == 6 ? 2 : place + 10;
    switch (p) {
      case 1: t = hundredths(word); has[0] = true; break; case 2: fix = kind == 1 ? word[0] == 'A' : word[0] > '0'; break;
      case 3: angle(word, la); break; case 4: la.negative = word[0] == 'S'; break; case 5: angle(word, ln); break; case 6: ln.negative = word[0] == 'W'; break;
      case 7: kn = hundredths(word); has[2] = true; break; case 8: dir = hundredths(word); has[3] = true; break; case 9: d = atol(word); has[1] = true; break;
      case 17: sats = atol(word); has[4] = true; break; case 18: hd = hundredths(word); has[5] = true; break; case 19: up = hundredths(word); break;
    }
    return false;
  }
public:
  TinyGPSLocation location; TinyGPSDate date; TinyGPSTime time; TinyGPSSpeed speed; TinyGPSCourse course; TinyGPSAltitude altitude; TinyGPSInteger satellites; TinyGPSHDOP hdop;
  bool encode(char c) {
    seen++; bool done = false;
    switch (c) {
      case ',': sum ^= c; done = term(); place++; n = 0; return done;
      case '*': case '\\r': case '\\n': if (n || c == '*') { if (c == '*' || check) done = term(); } place++; n = 0; check = c == '*'; return done;
      case '$': n = place = kind = sum = 0; check = fix = false; memset(has, 0, sizeof has); return false;
      default: if (n < sizeof word - 1) word[n++] = c; if (!check) sum ^= c; return false;
    }
  }
  TinyGPSPlus &operator<<(char c) { encode(c); return *this; }
  static const char *libraryVersion() { return _GPS_VERSION; }
  static double distanceBetween(double a, double b, double c, double e) { double dl = radians(b - e), sl = sin(dl), cl = cos(dl); a = radians(a); c = radians(c); double sa = sin(a), ca = cos(a), sc = sin(c), cc = cos(c), x = ca * sc - sa * cc * cl, y = cc * sl; return atan2(sqrt(x * x + y * y), sa * sc + ca * cc * cl) * 6372795; }
  static double courseTo(double a, double b, double c, double e) { double dl = radians(e - b); a = radians(a); c = radians(c); double x = sin(dl) * cos(c), y = cos(a) * sin(c) - sin(a) * cos(c) * cos(dl), v = atan2(x, y); if (v < 0) v += TWO_PI; return v * RAD_TO_DEG; }
  static const char *cardinal(double course) { static const char *const names[] = {"N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"}; return names[(int)((course + 11.25) / 22.5) % 16]; }
  uint32_t charsProcessed() const { return seen; } uint32_t sentencesWithFix() const { return fixes; } uint32_t failedChecksum() const { return bad; } uint32_t passedChecksum() const { return good; }
};
`

/** The files of these libraries that the code asks for */
export function measureHeaders(code: string): Record<string, string> {
  const has = (r: RegExp) => r.test(code), bme = has(/Adafruit_BME280/), bmp = has(/Adafruit_BMP280/)
  return {
    ...(has(/OneWire|DallasTemperature/) ? { 'OneWire.h': WIRE } : {}), ...(has(/DallasTemperature/) ? { 'DallasTemperature.h': DALLAS } : {}),
    ...(bme || bmp ? { 'bzWeather.h': WEATHER } : {}), ...(bme ? { 'Adafruit_BME280.h': BME } : {}), ...(bmp ? { 'Adafruit_BMP280.h': BMP } : {}),
    ...(has(/HX711/) ? { 'HX711.h': SCALE } : {}), ...(has(/BH1750/) ? { 'BH1750.h': LUX } : {}), ...(has(/Adafruit_INA219/) ? { 'Adafruit_INA219.h': INA } : {}),
    ...(has(/TinyGPS(Plus|\+\+)/) ? { 'TinyGPSPlus.h': GPS, 'TinyGPS++.h': '#pragma once\n#include <TinyGPSPlus.h>\n' } : {}),
  }
}
