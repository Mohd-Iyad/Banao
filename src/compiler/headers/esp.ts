// What ESP code can use on Banao's stand-in chip. Written for Banao: the names are the ones the ESP cores use, the code is ours.
// The chip has a few extra registers (src/sim/board/esp.ts) for its pins; the addresses must match the ones there.
import { netHeaders } from './net.ts'
import { type EspBoard, is32 } from '../boards.ts'
import { ports, usesPorts } from './modules.ts'
import { PULSES } from './shine.ts'
import { STD, STD_NAMES } from './std.ts'
import { ALARMS, PREFERENCES, TASKS, TICKER } from './tasks.ts'

const PINS: Record<EspBoard, string> = {
  esp32: `#define LED_BUILTIN 2
#define A0 36L
#define A3 39L
#define A4 32L
#define A5 33L
#define A6 34L
#define A7 35L
#define A10 4L
#define A11 0L
#define A12 2L
#define A13 15L
#define A14 13L
#define A15 12L
#define A16 14L
#define A17 27L
#define A18 25L
#define A19 26L
#define DAC1 25L
#define DAC2 26L
#define SDA 21L
#define SCL 22L
#define SS 5L
#define MOSI 23L
#define MISO 19L
#define SCK 18L
#define TX 1L
#define RX 3L`,
  esp8266: `#define LED_BUILTIN 2
#define A0 17L
#define D0 16L
#define D1 5L
#define D2 4L
#define D3 0L
#define D4 2L
#define D5 14L
#define D6 12L
#define D7 13L
#define D8 15L
#define D9 3L
#define D10 1L
#define SDA 4L
#define SCL 5L
#define SS 15L
#define MOSI 13L
#define MISO 12L
#define SCK 14L
#define TX 1L
#define RX 3L`,
  esp32s3: `#define CONFIG_IDF_TARGET_ESP32S3 1
#define LED_BUILTIN 97
#define RGB_BUILTIN 97
${Array.from({ length: 20 }, (_, i) => `#define A${i} ${i + 1}L`).join('\n')}
#define SDA 8L
#define SCL 9L
#define SS 10L
#define MOSI 11L
#define MISO 13L
#define SCK 12L
#define TX 43L
#define RX 44L`,
  esp32c3: `#define CONFIG_IDF_TARGET_ESP32C3 1
#define LED_BUILTIN 30
#define RGB_BUILTIN 30
${Array.from({ length: 6 }, (_, i) => `#define A${i} ${i}L`).join('\n')}
#define SDA 8L
#define SCL 9L
#define SS 7L
#define MOSI 6L
#define MISO 5L
#define SCK 4L
#define TX 21L
#define RX 20L`,
}

const common = (board: EspBoard) => `#pragma once
#include <Arduino.h>
#define BANAO_ESP
#undef LED_BUILTIN
#undef digitalPinToInterrupt
${PINS[board]}
#define digitalPinToInterrupt(p) (p)
#define INPUT_PULLDOWN 3
#define IRAM_ATTR
#define ICACHE_RAM_ATTR
#define BZ8(a) (*(volatile uint8_t*)(a))
#define BZ32(a) (*(volatile uint32_t*)(a))
struct BzLock { uint8_t s; BzLock() : s(SREG) { cli(); } ~BzLock() { SREG = s; } };

inline void bzPinMode(uint8_t p, uint8_t m) { BzLock l; BZ8(0xD0) = p; BZ8(0xD1) = m; }
inline void bzDigitalWrite(uint8_t p, uint8_t v) { BzLock l; BZ8(0xD0) = p; BZ8(0xD2) = v; }
inline long bzDigitalRead(uint8_t p) { BzLock l; BZ8(0xD0) = p; return BZ8(0xD3); }
inline long bzAnalogRead(uint8_t p) { uint8_t a, b; { BzLock l; BZ8(0xD0) = p; BZ8(0xD4) = 1; a = BZ8(0xD5); b = BZ8(0xD6); } delayMicroseconds(40); return a | (long)b << 8; }
/** A repeating pulse made by the chip itself. ms: how long, 0 is until told otherwise. */
inline void bzPulse(uint8_t p, uint32_t period, uint32_t high, uint32_t ms = 0) { BzLock l; BZ8(0xD0) = p; BZ32(0xE0) = period; BZ32(0xE4) = high; BZ32(0xE8) = ms; BZ8(0xEC) = 1; }

inline void bzTone(uint8_t p, uint32_t hz, uint32_t ms = 0) { if (hz) bzPulse(p, F_CPU / hz, F_CPU / hz / 2, ms); }
inline void bzNoTone(uint8_t p) { bzPulse(p, 0, 0); }
inline unsigned long bzPulseIn(uint8_t p, uint8_t v, unsigned long most = 1000000UL) {
  BzLock *none = 0; (void)none; BZ8(0xD0) = p; unsigned long t = micros();
  while ((BZ8(0xD3) != 0) == (v != 0)) if (micros() - t > most) return 0;
  while ((BZ8(0xD3) != 0) != (v != 0)) if (micros() - t > most) return 0;
  unsigned long a = micros();
  while ((BZ8(0xD3) != 0) == (v != 0)) if (micros() - t > most) return 0;
  return micros() - a;
}
inline void bzShiftOut(uint8_t d, uint8_t c, uint8_t order, uint8_t v) { for (uint8_t i = 0; i < 8; i++) { bzDigitalWrite(d, order == LSBFIRST ? v >> i & 1 : v >> (7 - i) & 1); bzDigitalWrite(c, HIGH); bzDigitalWrite(c, LOW); } }
inline uint8_t bzShiftIn(uint8_t d, uint8_t c, uint8_t order) { uint8_t v = 0; for (uint8_t i = 0; i < 8; i++) { bzDigitalWrite(c, HIGH); if (bzDigitalRead(d)) v |= 1 << (order == LSBFIRST ? i : 7 - i); bzDigitalWrite(c, LOW); } return v; }
#define pinMode bzPinMode
#define digitalWrite bzDigitalWrite
#define digitalRead bzDigitalRead
#define analogRead bzAnalogScaled
#define tone bzTone
#define noTone bzNoTone
#define pulseIn bzPulseIn
#define pulseInLong bzPulseIn
#define shiftOut bzShiftOut
#define shiftIn bzShiftIn
/** The chip always measures with all its bits; a sketch can ask for fewer or more */
static uint8_t bzReadBits = ${is32(board) ? 12 : 10};
inline long bzAnalogScaled(uint8_t p) { long v = bzAnalogRead(p); return bzReadBits <= ${is32(board) ? 12 : 10} ? v >> (${is32(board) ? 12 : 10} - bzReadBits) : v << (bzReadBits - ${is32(board) ? 12 : 10}); }
inline long analogReadMilliVolts(uint8_t p) { return bzAnalogRead(p) * 3300L / ${is32(board) ? 4095 : 1023}L; }

typedef void (*BzCall)(void);
static BzCall bzCalls[72];
/** Which pin changed. The chip keeps a list; 255 is the end of it. */
#ifdef BANAO_INTERRUPTS
ISR(SPM_READY_vect) { uint8_t was = BZ8(0xD0), p; while ((p = BZ8(0xD9)) != 255) { BzCall f = bzCalls[p]; if (f) f(); } BZ8(0xD0) = was; }
#endif
inline void bzAttach(uint8_t p, BzCall f, uint8_t when) { if (p > 48) return; BzLock l; bzCalls[p] = f; BZ8(0xD0) = p; BZ8(0xD8) = when; }
inline void bzDetach(uint8_t p) { BzLock l; BZ8(0xD0) = p; BZ8(0xD8) = 0; }
#define attachInterrupt bzAttach
#define detachInterrupt bzDetach

/** printf with numbers of every size: on this chip a plain int has 16 bits, on an ESP it has 32 */
struct BzArg {
  char k; union { long long q; long l; double d; const char *s; };
  BzArg(long v) : k('i'), q(v) {} BzArg(unsigned long v) : k('i'), q(v) {} BzArg(int v) : k('i'), q(v) {} BzArg(unsigned v) : k('i'), q(v) {}
  BzArg(char v) : k('i'), q(v) {} BzArg(signed char v) : k('i'), q(v) {} BzArg(unsigned char v) : k('i'), q(v) {} BzArg(bool v) : k('i'), q(v) {}
  BzArg(long long v) : k('i'), q(v) {} BzArg(unsigned long long v) : k('i'), q(v) {} BzArg(double v) : k('d'), d(v) {} BzArg(float v) : k('d'), d(v) {} BzArg(const char *v) : k('s'), s(v) {} BzArg(char *v) : k('s'), s(v) {}
};
/** A number of 64 bits as text, written backwards from the closing 0 at end */
inline char *bzDigits(unsigned long long v, char *end, uint8_t base, bool big = false) { *end = 0; do { uint8_t n = v % base; *--end = n < 10 ? '0' + n : (big ? 'A' : 'a') + n - 10; v /= base; } while (v); return end; }
inline void bzFormat(Print &out, const char *f, const BzArg *a, uint8_t n) {
  uint8_t at = 0;
  for (; *f; f++) {
    if (*f != '%') { out.write((uint8_t)*f); continue; }
    char spec[14], text[42]; uint8_t j = 0, wide = 0; int8_t places = -1; bool left = false; spec[j++] = '%'; f++;
    while (*f && strchr("-+ 0#", *f)) { if (*f == '-') left = true; if (j < 8) spec[j++] = *f; f++; }
    while (isdigit(*f)) { wide = wide * 10 + (*f - '0'); if (j < 8) spec[j++] = *f; f++; }
    if (*f == '.') { f++; places = 0; while (isdigit(*f)) places = places * 10 + (*f++ - '0'); }
    uint8_t longs = 0; while (*f == 'l' || *f == 'h' || *f == 'z') { if (*f == 'l') longs++; f++; }
    if (!*f) return; if (*f == '%') { out.write((uint8_t)'%'); continue; }
    if (at >= n) continue; const BzArg &x = a[at++];
    if (*f == 's') { const char *s = x.k == 's' ? x.s : "?"; uint8_t len = strlen(s); if (places >= 0 && places < len) len = places; if (!left) for (uint8_t i = len; i < wide; i++) out.write((uint8_t)' '); out.write((const uint8_t*)s, len); if (left) for (uint8_t i = len; i < wide; i++) out.write((uint8_t)' '); continue; }
    if (*f == 'c') { out.write((uint8_t)x.l); continue; }
    if (*f == 'f' || *f == 'g' || *f == 'e') { dtostrf(x.k == 'd' ? x.d : (double)x.l, 0, places < 0 ? 6 : places, text); for (uint8_t i = strlen(text); i < wide && !left; i++) out.write((uint8_t)(spec[1] == '0' ? '0' : ' ')); out.print(text); if (left) for (uint8_t i = strlen(text); i < wide; i++) out.write((uint8_t)' '); continue; }
    if (longs > 1 && x.k == 'i') {
      bool minus = x.q < 0 && (*f == 'd' || *f == 'i'); char *s = bzDigits(minus ? -x.q : x.q, text + 40, *f == 'x' || *f == 'X' ? 16 : 10, *f == 'X'); bool zero = strchr(spec, '0') == spec + 1 && !left; uint8_t len = strlen(s) + minus;
      if (minus && zero) out.write((uint8_t)'-'); for (uint8_t i = len; i < wide && !left; i++) out.write((uint8_t)(zero ? '0' : ' ')); if (minus && !zero) out.write((uint8_t)'-'); out.print(s); for (uint8_t i = len; i < wide && left; i++) out.write((uint8_t)' '); continue;
    }
    spec[j++] = 'l'; spec[j++] = *f; spec[j] = 0; snprintf(text, sizeof text, spec, x.k == 'd' ? (long)x.d : x.l); out.print(text);
  }
}
struct BzBuffer : Print { char *b; size_t n, at; BzBuffer(char *p, size_t s) : b(p), n(s), at(0) { if (s) b[0] = 0; } size_t write(uint8_t c) { if (at + 1 < n) { b[at] = c; b[at + 1] = 0; } at++; return 1; } using Print::write; };
template <class... A> long bzSnprintf(char *b, size_t n, const char *f, A... a) { BzArg v[] = {BzArg(a)..., BzArg(0L)}; BzBuffer o(b, n); bzFormat(o, f, v, sizeof...(a)); return o.at; }
template <class... A> long bzSprintf(char *b, const char *f, A... a) { return bzSnprintf(b, 0xffff, f, a...); }

struct BzSerial : Stream {
  void begin(unsigned long speed) { Serial.begin(speed); } void begin(unsigned long speed, long) { Serial.begin(speed); } void end() { Serial.end(); }
  int available() { return Serial.available(); } int read() { return Serial.read(); } int peek() { return Serial.peek(); } void flush() { Serial.flush(); }
  size_t write(uint8_t c) { return Serial.write(c); } using Print::write; size_t write(int c) { return Serial.write((uint8_t)c); } size_t write(long c) { return Serial.write((uint8_t)c); } size_t write(unsigned long c) { return Serial.write((uint8_t)c); }
  using Print::print; using Print::println;
  size_t print(unsigned long long v, int base = 10) { char t[68]; return Print::print(bzDigits(v, t + 67, base, true)); } size_t print(long long v, int base = 10) { return v < 0 && base == 10 ? Print::print('-') + print((unsigned long long)-v) : print((unsigned long long)v, base); }
  size_t println(unsigned long long v, int base = 10) { return print(v, base) + println(); } size_t println(long long v, int base = 10) { return print(v, base) + println(); }
  void setDebugOutput(bool) {} operator bool() { return true; }
  template <class... A> size_t printf(const char *f, A... a) { BzArg v[] = {BzArg(a)..., BzArg(0L)}; bzFormat(*this, f, v, sizeof...(a)); return 0; }
};
static BzSerial bzSerial;
#define Serial bzSerial
#define sprintf bzSprintf
#define snprintf bzSnprintf

/** qsort wants a 16-bit answer from the comparing function, and the student's gives 32 */
typedef long (*BzCompare)(const void *, const void *);
static BzCompare bzCompare;
inline int bzCompareNow(const void *a, const void *b) { long v = bzCompare(a, b); return v < 0 ? -1 : v > 0; }
inline void bzQsort(void *list, size_t n, size_t size, BzCompare f) { bzCompare = f; qsort(list, n, size, bzCompareNow); }
#define qsort bzQsort

/** On an ESP these are functions, and std::min must work too */
#undef min
#undef max
template <class A, class B> constexpr auto min(A a, B b) -> decltype(a + b) { return b < a ? b : a; }
template <class A, class B> constexpr auto max(A a, B b) -> decltype(a + b) { return a < b ? b : a; }

/** Placed before + - * << by widen(): makes a small number 32 bits, as on an ESP, and leaves everything else as it is */
struct BzWide {};
static constexpr BzWide bzWide = {};
#define BZ_AS(T, R) constexpr R operator+(T v, BzWide) { return v; } constexpr R operator-(T v, BzWide) { return v; } constexpr R operator*(T v, BzWide) { return v; }
BZ_AS(bool, long) BZ_AS(char, long) BZ_AS(signed char, long) BZ_AS(unsigned char, long) BZ_AS(short, long) BZ_AS(unsigned short, long) BZ_AS(int, long) BZ_AS(unsigned int, long)
BZ_AS(long, long) BZ_AS(unsigned long, unsigned long) BZ_AS(long long, long long) BZ_AS(unsigned long long, unsigned long long) BZ_AS(float, float) BZ_AS(double, double)
template <class T> constexpr T &&operator+(T &&v, BzWide) { return static_cast<T &&>(v); }
template <class T> constexpr T &&operator-(T &&v, BzWide) { return static_cast<T &&>(v); }
template <class T> constexpr T &&operator*(T &&v, BzWide) { return static_cast<T &&>(v); }

inline uint32_t bzRandom() { return (uint32_t)random() << 16 ^ random(); }
extern char *__brkval; extern char __heap_start;
struct BzChip { uint32_t getFreeHeap() { return (char *)SP - (__brkval ? __brkval : &__heap_start); } void restart() { cli(); BZ8(0xDA) = 1; for (;;) {} } };
static BzChip ESP;
`

/** `last`: the highest pin that can be an output */
const newer = (last: number) => `typedef uint8_t portMUX_TYPE;
#define portMUX_INITIALIZER_UNLOCKED 0
static uint8_t bzDeep, bzWas;
inline void portENTER_CRITICAL(portMUX_TYPE *) { uint8_t s = SREG; cli(); if (!bzDeep++) bzWas = s; }
inline void portEXIT_CRITICAL(portMUX_TYPE *) { if (!--bzDeep) SREG = bzWas; }
#define portENTER_CRITICAL_ISR portENTER_CRITICAL
#define portEXIT_CRITICAL_ISR portEXIT_CRITICAL
#define esp_random bzRandom
inline int64_t esp_timer_get_time() { return micros(); }
static long bzFreq = 1000, bzBits = 8;
struct BzLedc { long hz; uint8_t bits; };
static BzLedc bzLedc[${last + 1}];
inline void analogReadResolution(uint8_t bits) { if (bits >= 1 && bits <= 16) bzReadBits = bits; }
/** The only range Banao has, and the usual one: 0 to about 3.3 volts */
#define ADC_11db 3
inline void analogSetAttenuation(uint8_t) {}
inline void analogSetPinAttenuation(uint8_t, uint8_t) {}
inline void analogWriteResolution(uint8_t, uint8_t bits) { bzBits = bits; }
inline void analogWriteFrequency(uint8_t, uint32_t hz) { bzFreq = hz; }
inline void bzDuty(uint8_t p, long hz, uint8_t bits, uint32_t v) { uint32_t all = F_CPU / hz, top = 1UL << bits; bzPulse(p, all, v >= top - 1 ? all : (uint32_t)((float)all * v / top)); }
inline void bzAnalogWrite(uint8_t p, long v) { bzDuty(p, bzFreq, bzBits, v < 0 ? 0 : v); }
#define analogWrite bzAnalogWrite
inline bool ledcAttach(uint8_t p, uint32_t hz, uint8_t bits) { if (p > ${last} || !hz || !bits || bits > 14) return false; bzLedc[p].hz = hz; bzLedc[p].bits = bits; bzPulse(p, F_CPU / hz, 0); return true; }
inline bool ledcWrite(uint8_t p, uint32_t v) { if (p > ${last} || !bzLedc[p].hz) return false; bzDuty(p, bzLedc[p].hz, bzLedc[p].bits, v); return true; }
inline uint32_t ledcWriteTone(uint8_t p, uint32_t hz) { if (p > ${last} || !bzLedc[p].hz) return 0; if (hz) bzTone(p, hz); else bzNoTone(p); return hz; }
inline bool ledcDetach(uint8_t p) { if (p > ${last}) return false; bzLedc[p].hz = 0; bzNoTone(p); return true; }
`
const DAC = `inline bool dacWrite(uint8_t p, uint8_t v) { if (p != 25 && p != 26) return false; BzLock l; BZ8(0xD0) = p; BZ8(0xDB) = v; return true; }
`
/** The colour light on the newer boards. LED_BUILTIN is not a pin there, but another name for this light. */
const light = (pin: number) => `${PULSES}
inline void rgbLedWrite(uint8_t p, uint8_t r, uint8_t g, uint8_t b) { if (p == LED_BUILTIN) p = ${pin}; uint8_t all[3] = {g, r, b}; BZ8(0xD0) = p; BZ8(0xD1) = OUTPUT; BzLock l; BzPulses(p).send(all, 3); }
#define neopixelWrite rgbLedWrite
inline void bzLightOr(uint8_t p, uint8_t v) { if (p == LED_BUILTIN) { uint8_t n = v ? 64 : 0; rgbLedWrite(p, n, n, n); delayMicroseconds(300); } else bzDigitalWrite(p, v); }
#undef digitalWrite
#define digitalWrite bzLightOr
`
const ONLY: Record<EspBoard, string> = {
  esp32: newer(33) + DAC, esp32s3: newer(48) + light(48), esp32c3: newer(21) + light(8),
  esp8266: `static long bzFreq = 1000, bzTop = 255;
inline void analogWriteRange(uint32_t top) { bzTop = top; }
inline void analogWriteResolution(int bits) { bzTop = (1L << bits) - 1; }
inline void analogWriteFreq(uint32_t hz) { bzFreq = hz < 100 ? 100 : hz > 40000UL ? 40000UL : hz; }
inline void bzAnalogWrite(uint8_t p, long v) { uint32_t all = F_CPU / bzFreq; bzPulse(p, all, v <= 0 ? 0 : v >= bzTop ? all : (uint32_t)((float)all * v / bzTop)); }
#define analogWrite bzAnalogWrite
`,
}

const SERVO = (short: number, long: number) => `#pragma once
class Servo {
  uint8_t pin; int lo, hi, us;
public:
  Servo() : pin(255), lo(${short}), hi(${long}), us(1500) {}
  long attach(long p) { return attach(p, ${short}L, ${long}L); }
  long attach(long p, long a, long b) { pin = p; lo = a; hi = b; pinMode(pin, OUTPUT); writeMicroseconds(us); return 1; }
  void setPeriodHertz(long) {}
  void write(long v) { if (v >= 500) { writeMicroseconds(v); return; } v = constrain(v, 0L, 180L); writeMicroseconds(lo + (hi - lo) * v / 180); }
  void writeMicroseconds(long v) { us = v; if (pin != 255) bzPulse(pin, F_CPU / 50, (F_CPU / 1000000UL) * v); }
  long read() { return ((us - lo) * 180L + (hi - lo) / 2) / (hi - lo); }
  long readMicroseconds() { return us; }
  bool attached() { return pin != 255; }
  void detach() { if (pin != 255) { bzNoTone(pin); pin = 255; } }
};
`

const DHT = `#pragma once
#define DHT11 11
#define DHT22 22
#define DHT21 21
class DHT {
  uint8_t pin, kind, b[5]; unsigned long last; bool good, any;
  /** Turns of a small loop while the wire stays at this level; 0 is too long */
  unsigned wait(uint8_t level) { unsigned n = 1; while ((BZ8(0xD3) != 0) == level) if (++n > 2000) return 0; return n; }
  bool look() {
    if (any && millis() - last < 2000) return good;
    any = true; last = millis(); good = false; memset(b, 0, 5);
    pinMode(pin, INPUT_PULLUP); delay(1); pinMode(pin, OUTPUT); digitalWrite(pin, LOW); if (kind == DHT11) delay(20); else delayMicroseconds(1100);
    BzLock l; BZ8(0xD0) = pin; BZ8(0xD1) = INPUT_PULLUP; delayMicroseconds(40);
    if (!wait(LOW) || !wait(HIGH)) return false;
    for (uint8_t i = 0; i < 40; i++) { unsigned low = wait(LOW), high = wait(HIGH); if (!low || !high) return false; b[i / 8] <<= 1; if (high > low) b[i / 8] |= 1; }
    return good = b[4] == (uint8_t)(b[0] + b[1] + b[2] + b[3]);
  }
public:
  DHT(uint8_t p, uint8_t t, uint8_t = 0) : pin(p), kind(t), last(0), good(false), any(false) {}
  void begin(uint8_t = 55) { pinMode(pin, INPUT_PULLUP); any = false; }
  float readTemperature(bool f = false, bool = false) {
    if (!look()) return NAN;
    float t = kind == DHT11 ? b[2] + (b[3] & 15) * 0.1 : ((b[2] & 127) * 256.0 + b[3]) * 0.1; if (kind == DHT11 ? b[3] & 128 : b[2] & 128) t = -t;
    return f ? convertCtoF(t) : t;
  }
  float readHumidity(bool = false) { return !look() ? NAN : kind == DHT11 ? b[0] + b[1] * 0.1 : (b[0] * 256.0 + b[1]) * 0.1; }
  float convertCtoF(float c) { return c * 1.8 + 32; }
  float convertFtoC(float f) { return (f - 32) * 0.55555; }
  bool read(bool = false) { return look(); }
};
`

const WIRE = `#pragma once
#include_next <Wire.h>
struct BzWire : TwoWire {
  void begin() { TwoWire::begin(); }
  bool begin(long sda, long scl) { BZ8(0xDC) = sda; BZ8(0xDD) = scl; TwoWire::begin(); return true; }
  void beginTransmission(long a) { TwoWire::beginTransmission((uint8_t)a); }
  long requestFrom(long a, long n) { return TwoWire::requestFrom((uint8_t)a, (uint8_t)n); }
  size_t write(uint8_t v) { return TwoWire::write(v); } size_t write(long v) { return TwoWire::write((uint8_t)v); } size_t write(const uint8_t *p, size_t n) { return TwoWire::write(p, n); }
};
static BzWire bzWire;
#define Wire bzWire
`

const WIFI = `#pragma once
#include <IPAddress.h>
#define WL_IDLE_STATUS 0
#define WL_NO_SSID_AVAIL 1
#define WL_CONNECTED 3
#define WL_CONNECT_FAILED 4
#define WL_DISCONNECTED 6
#define WIFI_OFF 0
#define WIFI_AUTH_OPEN 0
#define WIFI_STA 1
#define WIFI_AP 2
#define WIFI_AP_STA 3
typedef int wl_status_t;
struct BzIp : IPAddress {
  BzIp(uint8_t a, uint8_t b, uint8_t c, uint8_t d) : IPAddress(a, b, c, d) {}
  String toString() { return String((*this)[0]) + "." + String((*this)[1]) + "." + String((*this)[2]) + "." + String((*this)[3]); }
};
/** Banao's practice network. It joins after about two seconds, like a real one. Its address is only for Banao. */
class BzWiFi {
  String name; unsigned long since; bool on;
  bool found() { return name == "Banao-WiFi"; }
public:
  BzWiFi() : since(0), on(false) {}
  long begin(const char *ssid, const char * = 0) { name = ssid; since = millis(); on = true; BZ8(0xDE) = 1; return status(); }
  long begin(const String &ssid, const String &) { return begin(ssid.c_str()); }
  long status() { if (!on) return WL_DISCONNECTED; if (millis() - since < 1800) return WL_DISCONNECTED; return found() ? WL_CONNECTED : WL_NO_SSID_AVAIL; }
  bool isConnected() { return status() == WL_CONNECTED; }
  bool mode(long) { return true; }
  void setHostname(const char *) {} void setAutoReconnect(bool) {}
  bool disconnect(bool = false) { on = false; BZ8(0xDE) = 0; return true; } bool reconnect() { since = millis(); on = true; BZ8(0xDE) = 1; return true; }
  String SSID() { return isConnected() ? name : String(); } String SSID(long i) { return i == 0 ? String("Banao-WiFi") : String(); }
  /** A look around finds the practice network and nothing else */
  long scanNetworks() { delay(2000); return 1; } void scanDelete() {} long RSSI(long i = 0) { return i == 0 ? -55 : 0; } long encryptionType(long) { return WIFI_AUTH_OPEN; }
  String macAddress() { return "24:6F:28:00:00:01"; }
  BzIp localIP() { return isConnected() ? BzIp(192, 168, 1, 50) : BzIp(0, 0, 0, 0); }
};
static BzWiFi WiFi;
`
/** On a real board, too, the Wi-Fi file brings its client with it */
const CLIENT_TOO = '#include <WiFiClient.h>\n'

/** Does this code use FreeRTOS? */
export const usesTasks = (code: string) => /\b(xTask|vTask|xQueue|xSemaphore|taskYIELD)/.test(code)

/** Files that lie beside the student's sketch while it is compiled for this board */
export function espHeaders(board: EspBoard, code: string): Record<string, string> {
  return {
    'banao_esp.h': (/attachInterrupt|\bEncoder\.h|Ticker|timerBegin|hw_timer_t|SoftwareSerial|IRremote|\bSerial[12]\b/.test(code) ? '#define BANAO_INTERRUPTS\n' : '') + common(board) + ONLY[board] + (/Ticker|timerBegin|hw_timer_t/.test(code) ? ALARMS : '') + (usesTasks(code) ? TASKS : '') + (is32(board) && usesPorts(code) ? ports(board) : ''),
    ...(STD_NAMES.test(code) && STD), ...(/Ticker\.h/.test(code) && { 'Ticker.h': TICKER }), ...(/Preferences\.h/.test(code) && { 'Preferences.h': PREFERENCES }),
    'DHT.h': DHT, 'Wire.h': WIRE, 'pgmspace.h': '#include <avr/pgmspace.h>\n',
    ...(is32(board) ? { 'ESP32Servo.h': SERVO(544, 2400), 'WiFi.h': WIFI + CLIENT_TOO } : { 'Servo.h': SERVO(1000, 2000), 'ESP8266WiFi.h': WIFI + CLIENT_TOO }),
    ...(/HTTPClient|WebServer|WiFiClient|PubSubClient/.test(code) ? netHeaders(board) : { 'WiFiClient.h': '#pragma once\n' }),
  }
}
