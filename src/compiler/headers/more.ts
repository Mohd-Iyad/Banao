// Two small libraries for every board, written for Banao with the names people know from the real ones.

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

/** The files that this code asks for */
export const moreHeaders = (code: string): Record<string, string> => ({ ...(/EEPROM\.h/.test(code) && { 'EEPROM.h': EEPROM }), ...(/NewPing\.h/.test(code) && { 'NewPing.h': NEWPING }) })
