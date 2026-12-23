// Wire, Servo and DHT for the Mega-compatible board. The ready-made ones in public/compiler are built for the chip of the Uno,
// so these are Banao's own small ones, with the names people know. They lie beside the sketch and are compiled with it.

const WIRE = `#pragma once
#include <Arduino.h>
#include <util/twi.h>
#define BUFFER_LENGTH 32
#define WIRE_HAS_END 1
/** The two-wire bus, on pins 20 (SDA) and 21 (SCL). The board always leads. */
class TwoWire : public Stream {
  uint8_t to, out[BUFFER_LENGTH], many, in[BUFFER_LENGTH], got, at; bool busy, open, late, mark; unsigned long limit;
  uint8_t go(uint8_t how) {
    TWCR = _BV(TWINT) | _BV(TWEN) | how; unsigned long from = micros();
    while (!(TWCR & _BV(TWINT))) if (micros() - from > limit) { mark = late = true; TWCR = 0; begin(); return 0; }
    return TW_STATUS;
  }
  bool call(uint8_t first) { open = true; uint8_t s = go(_BV(TWSTA)); if (s != TW_START && s != TW_REP_START) return false; TWDR = first; s = go(0); return s == TW_MT_SLA_ACK || s == TW_MR_SLA_ACK; }
  void leave() { if (!late) { TWCR = _BV(TWINT) | _BV(TWEN) | _BV(TWSTO); for (uint8_t i = 0; TWCR & _BV(TWSTO) && i < 200; i++) delayMicroseconds(1); } open = false; }
public:
  TwoWire() : to(0), many(0), got(0), at(0), busy(false), open(false), late(false), mark(false), limit(25000) {}
  void begin() { digitalWrite(SDA, HIGH); digitalWrite(SCL, HIGH); TWSR = 0; if (!TWBR) TWBR = 72; TWCR = _BV(TWEN); }
  void begin(int) { begin(); } void end() { TWCR = 0; }
  void setClock(uint32_t hz) { TWBR = hz > 380000UL ? 12 : hz < 32000UL ? 242 : (F_CPU / hz - 16) / 2; }
  void setWireTimeout(uint32_t us = 25000, bool = false) { limit = us ? us : 1000000UL; } bool getWireTimeoutFlag() { return mark; } void clearWireTimeoutFlag() { mark = false; }
  void beginTransmission(int a) { to = a; many = 0; busy = true; }
  uint8_t endTransmission(uint8_t stop = true) {
    late = false; uint8_t bad = call(to << 1 | TW_WRITE) ? 0 : late ? 5 : 2;
    for (uint8_t i = 0; !bad && i < many; i++) { TWDR = out[i]; if (go(0) != TW_MT_DATA_ACK) bad = late ? 5 : 3; }
    if (stop || bad) leave(); busy = false; many = 0; return bad;
  }
  uint8_t requestFrom(int a, int n, int stop = true) {
    got = at = 0; late = false; if (n > BUFFER_LENGTH) n = BUFFER_LENGTH;
    if (n > 0 && call((uint8_t)a << 1 | TW_READ)) while (got < n) { uint8_t s = go(got + 1 < n ? _BV(TWEA) : 0); if (s != TW_MR_DATA_ACK && s != TW_MR_DATA_NACK) break; in[got++] = TWDR; }
    if (stop || !got) leave(); return got;
  }
  uint8_t requestFrom(uint8_t a, uint8_t n, uint32_t reg, uint8_t size, uint8_t stop) { beginTransmission(a); while (size--) write((uint8_t)(reg >> (size * 8))); endTransmission(false); return requestFrom((int)a, (int)n, (int)stop); }
  virtual size_t write(uint8_t v) { if (!busy || many >= BUFFER_LENGTH) return 0; out[many++] = v; return 1; }
  virtual size_t write(const uint8_t *p, size_t n) { size_t i = 0; while (i < n && write(p[i])) i++; return i; }
  size_t write(int n) { return write((uint8_t)n); } size_t write(unsigned int n) { return write((uint8_t)n); } size_t write(long n) { return write((uint8_t)n); } size_t write(unsigned long n) { return write((uint8_t)n); }
  using Print::write;
  virtual int available() { return got - at; } virtual int read() { return at < got ? in[at++] : -1; } virtual int peek() { return at < got ? in[at] : -1; } virtual void flush() {}
  void onReceive(void (*)(int)) {} void onRequest(void (*)()) {}
};
static TwoWire Wire;
`

const SERVO = `#pragma once
#include <Arduino.h>
#define MIN_PULSE_WIDTH 544
#define MAX_PULSE_WIDTH 2400
#define DEFAULT_PULSE_WIDTH 1500
#define REFRESH_INTERVAL 20000
#define MAX_SERVOS 36
#define INVALID_SERVO 255
/** Timer 5 counts half microseconds and never stops. Its three alarms each look after 12 servos, one after the other. So pins 44, 45 and 46 cannot dim while a servo is attached, as with the original. */
struct BzArm { volatile uint8_t *port; uint8_t bit; bool on; volatile unsigned int half; };
static BzArm bzArms[MAX_SERVOS]; static uint8_t bzArmCount; static volatile int8_t bzArmNow[3] = {-1, -1, -1}; static unsigned int bzArmFrom[3];
static inline unsigned int bzArmStep(uint8_t g) {
  int8_t n = bzArmNow[g]; BzArm *a = bzArms + g * 12; uint8_t most = bzArmCount > g * 12 + 12 ? 12 : bzArmCount - g * 12;
  if (n < 0) bzArmFrom[g] = TCNT5; else if (a[n].on) *a[n].port &= ~a[n].bit;
  bzArmNow[g] = ++n;
  if (n < most) { unsigned int t = TCNT5 + a[n].half; if (a[n].on) *a[n].port |= a[n].bit; return t; }
  bzArmNow[g] = -1; unsigned int now = TCNT5; return now - bzArmFrom[g] + 16 < REFRESH_INTERVAL * 2U ? bzArmFrom[g] + REFRESH_INTERVAL * 2U : now + 16;
}
ISR(TIMER5_COMPA_vect) { OCR5A = bzArmStep(0); }
ISR(TIMER5_COMPB_vect) { OCR5B = bzArmStep(1); }
ISR(TIMER5_COMPC_vect) { OCR5C = bzArmStep(2); }
class Servo {
  uint8_t me; int low, high;
public:
  Servo() : low(MIN_PULSE_WIDTH), high(MAX_PULSE_WIDTH) { if (bzArmCount < MAX_SERVOS) { me = bzArmCount++; bzArms[me].half = DEFAULT_PULSE_WIDTH * 2; } else me = INVALID_SERVO; }
  uint8_t attach(int pin) { return attach(pin, MIN_PULSE_WIDTH, MAX_PULSE_WIDTH); }
  uint8_t attach(int pin, int least, int most) {
    if (me == INVALID_SERVO) return me; pinMode(pin, OUTPUT); low = least; high = most;
    uint8_t s = SREG; cli(); bzArms[me].port = portOutputRegister(digitalPinToPort(pin)); bzArms[me].bit = digitalPinToBitMask(pin); bzArms[me].on = true;
    uint8_t g = me / 12; if (!TIMSK5) { TCCR5A = 0; TCCR5B = _BV(CS51); }
    if (!(TIMSK5 & _BV(OCIE5A + g))) { bzArmNow[g] = -1; (&OCR5A)[g] = TCNT5 + 100 + g * 900; TIFR5 = _BV(OCF5A + g); TIMSK5 |= _BV(OCIE5A + g); }
    SREG = s; return me;
  }
  void detach() {
    if (me == INVALID_SERVO) return; uint8_t g = me / 12, s = SREG; cli(); if (bzArms[me].on) *bzArms[me].port &= ~bzArms[me].bit; bzArms[me].on = false; bool any = false; for (uint8_t i = g * 12; i < g * 12 + 12; i++) any |= bzArms[i].on;
    if (!any) TIMSK5 &= ~_BV(OCIE5A + g); SREG = s;
  }
  void write(int v) { if (v < MIN_PULSE_WIDTH) v = map(constrain(v, 0, 180), 0, 180, low, high); writeMicroseconds(v); }
  void writeMicroseconds(int us) { if (me == INVALID_SERVO) return; us = constrain(us, low, high); uint8_t s = SREG; cli(); bzArms[me].half = us * 2; SREG = s; }
  int read() { return map(readMicroseconds() + 1, low, high, 0, 180); }
  int readMicroseconds() { return me == INVALID_SERVO ? 0 : bzArms[me].half / 2; }
  bool attached() { return me != INVALID_SERVO && bzArms[me].on; }
};
`

const DHT = `#pragma once
#include <Arduino.h>
#define DHT11 11
#define DHT12 12
#define DHT21 21
#define DHT22 22
#define AM2301 21
class DHT {
  uint8_t pin, kind, b[5]; unsigned long last; bool good, any;
  /** Turns of a small loop while the wire stays at this level; 0 is too long */
  unsigned wait(volatile uint8_t *in, uint8_t bit, bool level) { unsigned n = 1; while (((*in & bit) != 0) == level) if (++n > 3000) return 0; return n; }
  bool look(bool now) {
    if (any && !now && millis() - last < 2000) return good;
    any = true; last = millis(); good = false; memset(b, 0, 5);
    pinMode(pin, INPUT_PULLUP); delay(1); pinMode(pin, OUTPUT); digitalWrite(pin, LOW); if (kind == DHT21 || kind == DHT22) delayMicroseconds(1100); else delay(20);
    volatile uint8_t *in = portInputRegister(digitalPinToPort(pin)); uint8_t bit = digitalPinToBitMask(pin), s = SREG; bool ok;
    cli(); pinMode(pin, INPUT_PULLUP); delayMicroseconds(40); ok = wait(in, bit, false) && wait(in, bit, true);
    for (uint8_t i = 0; ok && i < 40; i++) { unsigned low = wait(in, bit, false), high = wait(in, bit, true); ok = low && high; b[i / 8] <<= 1; if (high > low) b[i / 8] |= 1; }
    SREG = s; return good = ok && b[4] == (uint8_t)(b[0] + b[1] + b[2] + b[3]);
  }
  bool fine() { return kind == DHT21 || kind == DHT22; }
public:
  DHT(uint8_t p, uint8_t t, uint8_t = 0) : pin(p), kind(t), last(0), good(false), any(false) {}
  void begin(uint8_t = 55) { pinMode(pin, INPUT_PULLUP); any = false; }
  bool read(bool now = false) { return look(now); }
  float readTemperature(bool f = false, bool now = false) {
    if (!look(now)) return NAN;
    float t = fine() ? ((b[2] & 127) * 256.0 + b[3]) * 0.1 : b[2] + (b[3] & 15) * 0.1; if (fine() ? b[2] & 128 : b[3] & 128) t = -t;
    return f ? convertCtoF(t) : t;
  }
  float readHumidity(bool now = false) { return !look(now) ? NAN : fine() ? (b[0] * 256.0 + b[1]) * 0.1 : b[0] + b[1] * 0.1; }
  float convertCtoF(float c) { return c * 1.8 + 32; } float convertFtoC(float f) { return (f - 32) * 0.55555; }
  float computeHeatIndex(bool f = true) { return computeHeatIndex(readTemperature(f), readHumidity(), f); }
  /** How hot it feels, by the formula of the weather service of the USA */
  float computeHeatIndex(float t, float h, bool f = true) {
    if (!f) t = convertCtoF(t); float r = 0.5 * (t + 61.0 + (t - 68.0) * 1.2 + h * 0.094);
    if (r > 79) {
      r = -42.379 + 2.04901523 * t + 10.14333127 * h - 0.22475541 * t * h - 0.00683783 * t * t - 0.05481717 * h * h + 0.00122874 * t * t * h + 0.00085282 * t * h * h - 0.00000199 * t * t * h * h;
      if (h < 13 && t >= 80 && t <= 112) r -= (13 - h) * 0.25 * sqrt((17 - fabs(t - 95)) / 17); else if (h > 85 && t >= 80 && t <= 87) r += (h - 85) * 0.1 * ((87 - t) * 0.2);
    }
    return f ? r : convertFtoC(r);
  }
};
`
/** Many sketches with a DHT name this file and never use it. The other way to read the sensor needs it. */
const SENSOR = `#pragma once
#include <Arduino.h>
struct sensors_event_t { int32_t version, sensor_id, type, timestamp; union { float temperature, relative_humidity, data[4]; }; };
struct sensor_t { char name[12]; int32_t version, sensor_id, type; float max_value, min_value, resolution; int32_t min_delay; };
`
const DHT_U = `#pragma once
#include <Adafruit_Sensor.h>
#include <DHT.h>
class DHT_Unified {
  DHT dht; uint8_t kind;
  void about(sensor_t *s, const char *n, float most, float least, float step) { memset(s, 0, sizeof(*s)); strncpy(s->name, n, 11); s->version = 1; s->sensor_id = -1; s->max_value = most; s->min_value = least; s->resolution = step; s->min_delay = kind == DHT11 ? 1000000L : 2000000L; }
public:
  struct Temperature { DHT_Unified *of; bool getEvent(sensors_event_t *e) { memset(e, 0, sizeof(*e)); e->timestamp = millis(); e->temperature = of->dht.readTemperature(); return true; } void getSensor(sensor_t *s) { bool one = of->kind == DHT11; of->about(s, one ? "DHT11" : "DHT22", one ? 50 : 125, one ? 0 : -40, one ? 2 : 0.5); } };
  struct Humidity { DHT_Unified *of; bool getEvent(sensors_event_t *e) { memset(e, 0, sizeof(*e)); e->timestamp = millis(); e->relative_humidity = of->dht.readHumidity(); return true; } void getSensor(sensor_t *s) { bool one = of->kind == DHT11; of->about(s, one ? "DHT11" : "DHT22", one ? 80 : 100, one ? 20 : 0, one ? 5 : 2); } };
  DHT_Unified(uint8_t p, uint8_t t, uint8_t = 0, int32_t = -1, int32_t = -1) : dht(p, t), kind(t) {}
  void begin() { dht.begin(); } Temperature temperature() { Temperature t = {this}; return t; } Humidity humidity() { Humidity h = {this}; return h; }
};
`

/** Files that lie beside the student's sketch while it is compiled for the Mega. A file is only read when something includes it. */
export const megaHeaders = (): Record<string, string> => ({ 'Wire.h': WIRE, 'Servo.h': SERVO, 'DHT.h': DHT, 'DHT_U.h': DHT_U, 'Adafruit_Sensor.h': SENSOR })
