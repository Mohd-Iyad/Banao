// SD.h for the card for files, on every board. Written for Banao with the names people know from the real ones.
// The orders that go over the wires are Banao's own (src/parts/models/sdcard.ts), because the card itself keeps the names and the places here.

const CARD = `#pragma once
#include <Arduino.h>
#include <SPI.h>
#define BZ_NAME 40
static uint8_t bzCardPin = 255; static SPIClass *bzCardWires = &SPI;
struct BzOrder {
  BzOrder(uint8_t what) { bzCardWires->beginTransaction(SPISettings(4000000, MSBFIRST, SPI_MODE0)); digitalWrite(bzCardPin, LOW); put(what); }
  ~BzOrder() { digitalWrite(bzCardPin, HIGH); bzCardWires->endTransaction(); }
  void put(uint8_t v) { bzCardWires->transfer(v); } void put4(uint32_t v) { put(v >> 24); put(v >> 16); put(v >> 8); put(v); }
  void name(const char *s) { uint8_t n = 0; while (s[n] && n < 80) n++; put(n); while (n--) put(*s++); }
  uint8_t get() { return bzCardWires->transfer(0xFF); } uint32_t get4() { uint32_t v = 0; for (uint8_t i = 0; i < 4; i++) v = v << 8 | get(); return v; }
  /* Without a card, or with a wrong wire, this answer does not come */
  bool answer() { return bzCardPin != 255 && get() == 0xA5; }
};
#if defined(BANAO_ESP) && defined(DAC1)
#define FILE_READ "r"
#define FILE_WRITE "w"
#define FILE_APPEND "a"
typedef const char *BzMode;
static uint8_t bzHow(BzMode m) { return m[0] == 'w' ? 2 : m[0] == 'a' ? 1 : 0; }
#else
#define FILE_READ 0
#define FILE_WRITE 1
typedef uint8_t BzMode;
static uint8_t bzHow(BzMode m) { return m ? 1 : 0; }
#endif
enum SeekMode { SeekSet = 0, SeekCur = 1, SeekEnd = 2 };
class File : public Stream {
  friend class SDClass; uint8_t h; bool folder; char label[BZ_NAME];
  void call(const char *path) { const char *s = path, *p = path; while (*p) { if (*p == '/' && p[1]) s = p + 1; p++; } uint8_t i = 0; for (; s[i] && s[i] != '/' && i < BZ_NAME - 1; i++) label[i] = s[i]; label[i] = 0; }
  bool order(uint8_t what) { if (!h) return false; BzOrder o(what); o.put(h); return o.answer() && o.get(); }
  void where(uint32_t &at, uint32_t &all) { at = all = 0; if (!h) return; BzOrder o(5); o.put(h); if (o.answer()) { at = o.get4(); all = o.get4(); } }
public:
  File() : h(0), folder(false) { label[0] = 0; }
  operator bool() const { return h != 0; }
  size_t write(uint8_t v) { return write(&v, 1); }
#ifdef BANAO_ESP
  size_t write(long v) { return write((uint8_t)v); } size_t write(unsigned long v) { return write((uint8_t)v); }
  template <class... A> size_t printf(const char *f, A... a) { BzArg v[] = {BzArg(a)..., BzArg(0L)}; bzFormat(*this, f, v, sizeof...(a)); return 0; }
#endif
  size_t write(const uint8_t *p, size_t n) {
    size_t done = 0; if (!h) return 0;
    while (n) { uint8_t k = n > 128 ? 128 : n; BzOrder o(3); o.put(h); o.put(k); for (uint8_t i = 0; i < k; i++) o.put(p[i]); if (!o.answer() || o.get() != k) break; p += k; n -= k; done += k; }
    return done;
  }
  using Print::write;
  int read(void *to, uint16_t n) {
    uint8_t *p = (uint8_t *)to; uint16_t done = 0; if (!h) return -1;
    while (done < n) { uint8_t k = n - done > 128 ? 128 : n - done, got; BzOrder o(4); o.put(h); o.put(k); got = o.answer() ? o.get() : 0; for (uint8_t i = 0; i < got; i++) p[done + i] = o.get(); done += got; if (got < k) break; }
    return done;
  }
  int read() { uint8_t v; return read(&v, 1) == 1 ? v : -1; }
  int peek() { if (!h) return -1; BzOrder o(6); o.put(h); return o.answer() && o.get() ? o.get() : -1; }
  int available() { uint32_t at, all; where(at, all); all -= at; return all > 32767 ? 32767 : all; }
  uint32_t position() { uint32_t at, all; where(at, all); return at; }
  uint32_t size() { uint32_t at, all; where(at, all); return all; }
  bool seek(uint32_t to) { if (!h) return false; BzOrder o(7); o.put(h); o.put4(to); return o.answer() && o.get(); }
  bool seek(uint32_t to, SeekMode from) { uint32_t at, all; where(at, all); return seek(from == SeekCur ? at + to : from == SeekEnd ? all - to : to); }
  void flush() { order(8); }
  void close() { order(9); h = 0; }
  char *name() { return label; }
  bool isDirectory() { return h && folder; }
  File openNextFile(BzMode = FILE_READ) {
    File f; if (!h || !folder) return f; BzOrder o(14); o.put(h); if (!o.answer()) return f;
    f.h = o.get(); o.get4(); f.folder = o.get(); uint8_t n = o.get(); for (uint8_t i = 0; i < n; i++) { char c = o.get(); if (i < BZ_NAME - 1) { f.label[i] = c; f.label[i + 1] = 0; } } return f;
  }
  void rewindDirectory() { order(15); }
};
#define CARD_NONE 0
#define CARD_SDHC 3
class SDClass {
  bool ready; bool ask(uint8_t what, const char *path) { if (!ready) return false; BzOrder o(what); o.name(path); return o.answer() && o.get(); }
#if defined(BANAO_ESP) && defined(DAC1)
  static bool fits(const char *p) { return p[0] == '/'; }
#else
  static bool fits(const char *) { return true; }
#endif
public:
  SDClass() : ready(false) {}
  bool begin(uint8_t pin = SS) { return begin(pin, SPI); }
  bool begin(uint8_t pin, SPIClass &wires, uint32_t = 4000000) {
    bzCardPin = pin; bzCardWires = &wires; digitalWrite(pin, HIGH); pinMode(pin, OUTPUT); if (&wires == &SPI) wires.begin(); BzOrder o(1);
#ifdef BANAO_ESP
    o.put(1);
#else
    o.put(0);
#endif
    return ready = o.answer() && o.get();
  }
  bool begin(uint32_t, uint8_t pin) { return begin(pin); }
  void end() { ready = false; }
  File open(const char *path, BzMode mode = FILE_READ) {
    File f; if (!ready || !fits(path)) return f; BzOrder o(2); o.put(bzHow(mode)); o.name(path); if (!o.answer()) return f;
    f.h = o.get(); o.get4(); f.folder = o.get(); if (f.h) f.call(path); return f;
  }
  bool exists(const char *p) { return ask(10, p); } bool remove(const char *p) { return ask(11, p); } bool mkdir(const char *p) { return ask(12, p); } bool rmdir(const char *p) { return ask(13, p); }
  File open(const String &p, BzMode mode = FILE_READ) { return open(p.c_str(), mode); }
  bool exists(const String &p) { return exists(p.c_str()); } bool remove(const String &p) { return remove(p.c_str()); } bool mkdir(const String &p) { return mkdir(p.c_str()); } bool rmdir(const String &p) { return rmdir(p.c_str()); }
#ifdef BANAO_ESP
  bool rename(const char *a, const char *b) { if (!ready) return false; BzOrder o(16); o.name(a); o.name(b); return o.answer() && o.get(); }
  uint8_t cardType() { return ready ? CARD_SDHC : CARD_NONE; }
  uint64_t cardSize() { return ready ? 4000000000ULL : 0; } uint64_t totalBytes() { return cardSize(); } uint64_t usedBytes() { if (!ready) return 0; BzOrder o(17); return o.answer() ? o.get4() : 0; }
#endif
};
static SDClass SD;
#ifdef BANAO_ESP
namespace fs { typedef SDClass FS; typedef ::File File; }
#endif
`

/** The files that this code asks for */
export const cardHeaders = (code: string): Record<string, string> => /\b(?:SD|FS)\.h/.test(code) ? { 'SD.h': CARD, ...(/\bFS\.h/.test(code) && { 'FS.h': '#pragma once\n#include <SD.h>\n' }) } : {}
