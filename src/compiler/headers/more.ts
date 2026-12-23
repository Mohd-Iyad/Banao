// Small libraries for every board, written for Banao with the names people know from the real ones.

/** The chip keeps these bytes when it is reset. Stop forgets them. */
const EEPROM = `#pragma once
#include <Arduino.h>
#include <avr/eeprom.h>
struct EERef {
  int at; EERef(int a) : at(a) {}
  operator uint8_t() const { return eeprom_read_byte((uint8_t*)at); }
  EERef &operator=(uint8_t v) { eeprom_update_byte((uint8_t*)at, v); return *this; }
  EERef &operator=(const EERef &r) { return *this = (uint8_t)r; }
  EERef &operator+=(uint8_t v) { return *this = *this + v; } EERef &operator-=(uint8_t v) { return *this = *this - v; }
  EERef &operator++() { return *this += 1; } EERef &operator--() { return *this -= 1; }
};
struct EEPROMClass {
  uint8_t read(int a) { return eeprom_read_byte((uint8_t*)a); }
  void write(int a, uint8_t v) { eeprom_write_byte((uint8_t*)a, v); }
  void update(int a, uint8_t v) { eeprom_update_byte((uint8_t*)a, v); }
  EERef operator[](int a) { return EERef(a); }
  template <class T> T &get(int a, T &v) { eeprom_read_block(&v, (void*)a, sizeof(T)); return v; }
  template <class T> const T &put(int a, const T &v) { eeprom_update_block(&v, (void*)a, sizeof(T)); return v; }
#ifdef BANAO_ESP
  size_t size = 0;
  bool begin(size_t n) { size = n; return n > 0 && n <= 2048; } bool commit() { return size > 0; } void end() {}
  size_t length() { return size; }
#else
  uint16_t length() { return E2END + 1; }
  int begin() { return 0; } int end() { return length(); }
#endif
};
static EEPROMClass EEPROM;
`

const NEWPING = `#pragma once
#include <Arduino.h>
#define NO_ECHO 0
class NewPing {
  uint8_t trig, echo; unsigned long most;
public:
  NewPing(uint8_t t, uint8_t e, unsigned int cm = 500) : trig(t), echo(e), most(cm * 58UL + 1000) {}
  unsigned long ping() {
    pinMode(trig, OUTPUT); pinMode(echo, INPUT); digitalWrite(trig, LOW); delayMicroseconds(4); digitalWrite(trig, HIGH); delayMicroseconds(10); digitalWrite(trig, LOW);
    unsigned long us = pulseIn(echo, HIGH, most); return us > most - 1000 ? NO_ECHO : us;
  }
  static unsigned int convert_cm(unsigned long us) { return (us + 28) / 57; }
  static unsigned int convert_in(unsigned long us) { return (us + 73) / 146; }
  unsigned long ping_cm() { return convert_cm(ping()); } unsigned long ping_in() { return convert_in(ping()); }
  unsigned long ping_median(uint8_t times = 5) {
    unsigned long seen[15]; uint8_t n = 0; if (times > 15) times = 15;
    for (uint8_t i = 0; i < times; i++) { unsigned long us = ping(); delay(29); if (us == NO_ECHO) continue; uint8_t j = n++; while (j && seen[j - 1] > us) { seen[j] = seen[j - 1]; j--; } seen[j] = us; }
    return n ? seen[n / 2] : NO_ECHO;
  }
};
`

const BOUNCE = `#pragma once
#include <Arduino.h>
class Bounce {
protected:
  uint8_t pin; uint16_t wait; bool now, seen, turned; unsigned long since, held, before;
public:
  Bounce() : pin(255), wait(10), now(true), seen(true), turned(false), since(0), held(0), before(0) {} Bounce(uint8_t p, uint16_t ms) : Bounce() { attach(p); wait = ms; }
  void attach(int p) { pin = p; now = seen = digitalRead(pin); since = held = millis(); } void attach(int p, int mode) { pinMode(p, mode); attach(p); }
  void interval(uint16_t ms) { wait = ms; }
  bool update() {
    bool v = digitalRead(pin); unsigned long t = millis(); turned = false; if (v != seen) { seen = v; since = t; }
    if (seen != now && t - since >= wait) { now = seen; turned = true; before = t - held; held = t; }
    return turned;
  }
  bool read() { return now; } bool changed() { return turned; } bool rose() { return turned && now; } bool fell() { return turned && !now; }
  unsigned long currentDuration() { return millis() - held; } unsigned long previousDuration() { return before; } unsigned long duration() { return currentDuration(); }
};
namespace Bounce2 {
  typedef ::Bounce Bounce;
  class Button : public ::Bounce {
    bool down;
  public:
    Button() : down(true) {} void setPressedState(bool s) { down = s; } bool getPressedState() { return down; }
    bool isPressed() { return now == down; } bool pressed() { return turned && now == down; } bool released() { return turned && now != down; }
  };
}
`
const EZBUTTON = `#pragma once
#include <Arduino.h>
#define COUNT_FALLING 0
#define COUNT_RISING 1
#define COUNT_BOTH 2
class ezButton {
  uint8_t pin, way; unsigned long wait, since, times; bool now, seen, last;
public:
  ezButton(int p, int mode = INPUT_PULLUP) : pin(p), way(COUNT_FALLING), wait(0), since(0), times(0) { pinMode(p, mode); now = seen = last = digitalRead(p); }
  void setDebounceTime(unsigned long ms) { wait = ms; } void setCountMode(int m) { way = m; } unsigned long getCount() { return times; } void resetCount() { times = 0; }
  int getState() { return now; } int getStateRaw() { return digitalRead(pin); } bool isPressed() { return last && !now; } bool isReleased() { return !last && now; }
  void loop() {
    bool v = digitalRead(pin); unsigned long t = millis(); if (v != seen) { seen = v; since = t; }
    last = now; if (t - since >= wait) now = seen; if (last != now && (way == COUNT_BOTH || now == (way == COUNT_RISING))) times++;
  }
};
`

/** The Uno's 16-bit timer counts up and down again, so one beat is twice the number in ICR1. Longest beat: about 8.4 seconds. */
const TIMERONE = `#pragma once
#include <Arduino.h>
/** The two pins that this timer can drive */
#ifdef __AVR_ATmega2560__
#define BZ_T1A 11
#define BZ_T1B 12
#else
#define BZ_T1A 9
#define BZ_T1B 10
#endif
static void (*volatile bzBeat)(); static uint8_t bzPace;
ISR(TIMER1_OVF_vect) { if (bzBeat) bzBeat(); }
class TimerOne {
public:
  void initialize(unsigned long us = 1000000) { TCCR1B = _BV(WGM13); TCCR1A = 0; bzPace = 0; setPeriod(us); start(); }
  void setPeriod(unsigned long us) {
    unsigned long n = us > 8388480UL ? 67107840UL : us * (F_CPU / 2000000UL); uint8_t pace = 1; if (!n) n = 1;
    while (n > 65535UL) { n >>= pace < 3 ? 3 : 2; pace++; }
    uint8_t was = SREG; cli(); ICR1 = n; if (TCNT1 > n) TCNT1 = n;
    if (pace != bzPace) { bzPace = pace; TCCR1B = _BV(WGM13) | pace; }
    SREG = was;
  }
  void start() { uint8_t was = SREG; cli(); TCNT1 = 0; TIFR1 = _BV(TOV1); SREG = was; resume(); }
  void restart() { start(); } void resume() { TCCR1B = _BV(WGM13) | bzPace; } void stop() { TCCR1B = _BV(WGM13); }
  void attachInterrupt(void (*f)()) { uint8_t was = SREG; cli(); bzBeat = f; TIFR1 = _BV(TOV1); TIMSK1 = _BV(TOIE1); SREG = was; }
  void attachInterrupt(void (*f)(), unsigned long us) { setPeriod(us); attachInterrupt(f); }
  void detachInterrupt() { TIMSK1 = 0; }
  void setPwmDuty(uint8_t pin, unsigned int duty) { unsigned int n = ((unsigned long)ICR1 * duty) >> 10; if (pin == BZ_T1A) OCR1A = n; else if (pin == BZ_T1B) OCR1B = n; }
  void pwm(uint8_t pin, unsigned int duty) { if (pin != BZ_T1A && pin != BZ_T1B) return; pinMode(pin, OUTPUT); setPwmDuty(pin, duty); TCCR1A |= pin == BZ_T1A ? _BV(COM1A1) : _BV(COM1B1); }
  void pwm(uint8_t pin, unsigned int duty, unsigned long us) { setPeriod(us); pwm(pin, duty); }
  void disablePwm(uint8_t pin) { if (pin == BZ_T1A) TCCR1A &= ~_BV(COM1A1); else if (pin == BZ_T1B) TCCR1A &= ~_BV(COM1B1); }
};
static TimerOne Timer1;
`

/** The files that this code asks for */
export const moreHeaders = (code: string): Record<string, string> => ({ ...(/EEPROM\.h/.test(code) && { 'EEPROM.h': EEPROM }), ...(/NewPing\.h/.test(code) && { 'NewPing.h': NEWPING }), ...(/Bounce2\.h/.test(code) && { 'Bounce2.h': BOUNCE }), ...(/ezButton\.h/.test(code) && { 'ezButton.h': EZBUTTON }),
  ...(/TimerOne\.h/.test(code) && { 'TimerOne.h': TIMERONE }),
  // No part uses these wires yet, but many sketches name the file without using it
  ...(/SPI\.h/.test(code) && !/\bSPI(?:\.(?!h\b)|Class|Settings)/.test(code) && { 'SPI.h': '#pragma once\n' }) })
