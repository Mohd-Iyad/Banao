// Tasks, chip timers and saved settings for the ESP boards, with the names the ESP cores use.

/**
 * Tasks take turns: another one goes on whenever this one waits (delay, vTaskDelay, a queue, a semaphore) or loop() ends.
 * A real ESP32 also changes over in the middle of a calculation.
 */
export const TASKS = `
#define portTICK_PERIOD_MS 1UL
#define portTICK_RATE_MS 1UL
#define portMAX_DELAY 0xffffffffUL
#define pdMS_TO_TICKS(ms) (ms)
#define pdTRUE 1
#define pdFALSE 0
#define pdPASS 1
#define pdFAIL 0
#define tskIDLE_PRIORITY 0
#define configMAX_PRIORITIES 25
#define tskNO_AFFINITY 0x7fffffffL
typedef uint32_t TickType_t; typedef long BaseType_t; typedef unsigned long UBaseType_t; typedef void (*TaskFunction_t)(void *);
struct BzTask { uint16_t sp; BzTask *next; uint8_t *stack; TaskFunction_t run; void *with; bool dead, held; };
typedef BzTask *TaskHandle_t;
static BzTask bzFirst = {0, &bzFirst, 0, 0, 0, false, false}, *bzTask = &bzFirst;
/** Puts away the registers of one task and takes out those of another. noipa: the compiler must not guess which registers it leaves alone. */
static void bzSwap(uint16_t *, uint16_t) __attribute__((naked, noipa, used));
static void bzSwap(uint16_t *, uint16_t) {
  __asm__ __volatile__(
    "push r2\\n push r3\\n push r4\\n push r5\\n push r6\\n push r7\\n push r8\\n push r9\\n push r10\\n push r11\\n push r12\\n push r13\\n push r14\\n push r15\\n push r16\\n push r17\\n push r28\\n push r29\\n"
    "movw r30, r24\\n in r18, 0x3d\\n in r19, 0x3e\\n st Z, r18\\n std Z+1, r19\\n in r0, 0x3f\\n cli\\n out 0x3e, r23\\n out 0x3f, r0\\n out 0x3d, r22\\n"
    "pop r29\\n pop r28\\n pop r17\\n pop r16\\n pop r15\\n pop r14\\n pop r13\\n pop r12\\n pop r11\\n pop r10\\n pop r9\\n pop r8\\n pop r7\\n pop r6\\n pop r5\\n pop r4\\n pop r3\\n pop r2\\n ret\\n");
}
/** The Arduino core calls this while it waits */
void yield(void) {
  for (BzTask *p = bzTask; p->next != p;) { BzTask *n = p->next; if (n->dead && n != bzTask) { p->next = n->next; if (n != &bzFirst) { free(n->stack); free(n); } } else p = n; if (p == bzTask) break; }
  BzTask *was = bzTask, *n = was->next; while (n != was && (n->dead || n->held)) n = n->next;
  if (n == was) { if (was->dead || was->held) { delayMicroseconds(50); } return; }
  bzTask = n; bzSwap(&was->sp, n->sp);
}
inline void vTaskDelete(TaskHandle_t t) { if (!t) t = bzTask; t->dead = true; while (bzTask->dead) yield(); }
static void bzBegin() { bzTask->run(bzTask->with); vTaskDelete(0); }
inline long xTaskCreate(TaskFunction_t f, const char *, uint32_t size, void *with, UBaseType_t, TaskHandle_t *out = 0) {
  size = size < 400 ? 400 : size > 1500 ? 1500 : size;
  // Memory for lists must stay below the first task's own stack
  if (!__malloc_heap_end) __malloc_heap_end = (char *)SP - 4000;
  BzTask *t = (BzTask *)malloc(sizeof(BzTask)); uint8_t *s = t ? (uint8_t *)malloc(size) : 0; if (!s) { free(t); return pdFAIL; }
  memset(s, 0, size); uint16_t start = (uint16_t)bzBegin; s[size - 1] = start; s[size - 2] = start >> 8;
  t->sp = (uint16_t)(s + size - 21); t->stack = s; t->run = f; t->with = with; t->dead = t->held = false; t->next = bzTask->next; bzTask->next = t; if (out) *out = t; return pdPASS;
}
inline long xTaskCreatePinnedToCore(TaskFunction_t f, const char *name, uint32_t size, void *with, UBaseType_t p, TaskHandle_t *out, long) { return xTaskCreate(f, name, size, with, p, out); }
inline void vTaskDelay(TickType_t ms) { if (ms) delay(ms); else yield(); }
inline TickType_t xTaskGetTickCount() { return millis(); }
inline void vTaskDelayUntil(TickType_t *last, TickType_t every) { *last += every; long left = *last - millis(); vTaskDelay(left > 0 ? left : 0); }
inline void vTaskSuspend(TaskHandle_t t) { if (!t) t = bzTask; t->held = true; while (bzTask->held) yield(); }
inline void vTaskResume(TaskHandle_t t) { t->held = false; }
inline TaskHandle_t xTaskGetCurrentTaskHandle() { return bzTask; }
#define taskYIELD yield

struct BzQueue { uint16_t size, room; volatile uint16_t n; uint16_t at; uint8_t d[1]; };
typedef BzQueue *QueueHandle_t; typedef BzQueue *SemaphoreHandle_t;
inline QueueHandle_t xQueueCreate(size_t room, size_t size) { BzQueue *q = (BzQueue *)malloc(sizeof(BzQueue) + room * size); if (q) { q->size = size; q->room = room; q->n = q->at = 0; } return q; }
inline bool bzPut(BzQueue *q, const void *v) { BzLock l; if (q->n >= q->room) return false; if (v) memcpy(q->d + (uint16_t)((q->at + q->n) % q->room) * q->size, v, q->size); q->n++; return true; }
inline bool bzTake(BzQueue *q, void *v, bool keep = false) { BzLock l; if (!q->n) return false; if (v) memcpy(v, q->d + q->at * q->size, q->size); if (!keep) { q->at = (q->at + 1) % q->room; q->n--; } return true; }
inline long xQueueSend(QueueHandle_t q, const void *v, TickType_t wait) { unsigned long t = millis(); while (!bzPut(q, v)) { if (millis() - t >= wait) return pdFALSE; yield(); } return pdTRUE; }
#define xQueueSendToBack xQueueSend
inline long xQueueReceive(QueueHandle_t q, void *v, TickType_t wait) { unsigned long t = millis(); while (!bzTake(q, v)) { if (millis() - t >= wait) return pdFALSE; yield(); } return pdTRUE; }
inline long xQueuePeek(QueueHandle_t q, void *v, TickType_t wait) { unsigned long t = millis(); while (!bzTake(q, v, true)) { if (millis() - t >= wait) return pdFALSE; yield(); } return pdTRUE; }
inline long xQueueSendFromISR(QueueHandle_t q, const void *v, BaseType_t *w = 0) { if (w) *w = pdFALSE; return bzPut(q, v); }
inline unsigned long uxQueueMessagesWaiting(QueueHandle_t q) { return q->n; }
inline SemaphoreHandle_t xSemaphoreCreateCounting(UBaseType_t most, UBaseType_t now) { BzQueue *q = xQueueCreate(most, 0); if (q) q->n = now; return q; }
inline SemaphoreHandle_t xSemaphoreCreateBinary() { return xSemaphoreCreateCounting(1, 0); }
inline SemaphoreHandle_t xSemaphoreCreateMutex() { return xSemaphoreCreateCounting(1, 1); }
inline long xSemaphoreTake(SemaphoreHandle_t s, TickType_t wait) { return xQueueReceive(s, 0, wait); }
inline long xSemaphoreGive(SemaphoreHandle_t s) { return bzPut(s, 0); }
inline long xSemaphoreGiveFromISR(SemaphoreHandle_t s, BaseType_t *w = 0) { if (w) *w = pdFALSE; return bzPut(s, 0); }
#define portYIELD_FROM_ISR(...)
`

/** Alarms that the chip itself keeps. They arrive as pin interrupts of pins that do not exist (src/sim/board/esp.ts). */
export const ALARMS = `
inline void bzAlarm(uint8_t slot, uint32_t cycles, uint8_t how, BzCall f) { BzLock l; bzCalls[40 + slot] = f; BZ8(0xD0) = 40 + slot; BZ32(0xE0) = cycles; BZ8(0xEF) = how; }
#ifdef ESP32
struct hw_timer_t { uint32_t hz; uint64_t count; bool again; BzCall f; };
static hw_timer_t bzTimers[4]; static uint8_t bzTimerCount;
inline hw_timer_t *timerBegin(uint32_t hz) { if (bzTimerCount > 3) return 0; hw_timer_t *t = &bzTimers[bzTimerCount++]; t->hz = hz; t->again = false; t->f = 0; return t; }
inline hw_timer_t *timerBegin(long n, long divider, bool) { hw_timer_t *t = &bzTimers[n & 3]; t->hz = 80000000UL / divider; t->f = 0; return t; }
inline void timerAttachInterrupt(hw_timer_t *t, BzCall f, bool = true) { t->f = f; }
inline void timerStart(hw_timer_t *t) { bzAlarm(t - bzTimers, (uint32_t)(t->count * F_CPU / t->hz), t->again ? 2 : 1, t->f); }
inline void timerStop(hw_timer_t *t) { bzAlarm(t - bzTimers, 0, 0, 0); }
inline void timerAlarm(hw_timer_t *t, uint64_t count, bool again, uint64_t) { t->count = count; t->again = again; timerStart(t); }
inline void timerAlarmWrite(hw_timer_t *t, uint64_t count, bool again) { t->count = count; t->again = again; }
#define timerAlarmEnable timerStart
#define timerAlarmDisable timerStop
#define timerDetachInterrupt timerStop
#define timerEnd timerStop
#endif
`

export const TICKER = `#pragma once
static uint8_t bzTickers;
class Ticker {
  uint8_t slot; bool on; bool go(uint32_t ms, uint8_t how, BzCall f) { if (slot > 7) return false; on = true; bzAlarm(slot, ms * (F_CPU / 1000), how, f); return true; }
public:
  Ticker() : slot(4 + bzTickers++), on(false) {}
  bool attach(float s, BzCall f) { return go(s * 1000, 2, f); } bool attach_ms(uint32_t ms, BzCall f) { return go(ms, 2, f); }
  bool once(float s, BzCall f) { return go(s * 1000, 1, f); } bool once_ms(uint32_t ms, BzCall f) { return go(ms, 1, f); }
  void detach() { on = false; if (slot < 8) bzAlarm(slot, 0, 0, 0); } bool active() { return on; }
};
`

/** Settings with a name, kept in the chip's lasting memory: [name length, value length, name, value] one after another, ended by 0 */
export const PREFERENCES = `#pragma once
#include <avr/eeprom.h>
class Preferences {
  String space; bool look;
  enum { FROM = 2048, TO = 4096 };
  static uint8_t get(int a) { return eeprom_read_byte((uint8_t *)a); } static void set(int a, uint8_t v) { eeprom_update_byte((uint8_t *)a, v); }
  static int next(int a) { return a + 2 + get(a) + get(a + 1); } static bool full(int a) { uint8_t n = get(a); return a < TO && n && n != 255; }
  int find(const String &k) { for (int a = FROM; full(a); a = next(a)) { if (get(a) != k.length()) continue; unsigned i = 0; while (i < k.length() && get(a + 2 + i) == (uint8_t)k[i]) i++; if (i == k.length()) return a; } return 0; }
  static int last() { int a = FROM; while (full(a)) a = next(a); return a; }
  static void cut(int a) { int n = next(a) - a, z = last(); for (; a + n <= z; a++) set(a, get(a + n)); }
  size_t put(const char *k, const void *v, size_t n) {
    String name = space + "." + k; if (look || n > 250 || name.length() > 40) return 0; int a = find(name); if (a && get(a + 1) != n) { cut(a); a = 0; }
    if (!a) { a = last(); if (a + 3 + (int)(name.length() + n) > TO) return 0; set(a, name.length()); set(a + 1, n); for (unsigned i = 0; i < name.length(); i++) set(a + 2 + i, name[i]); set(next(a), 0); }
    for (size_t i = 0; i < n; i++) set(a + 2 + name.length() + i, ((const uint8_t *)v)[i]); return n;
  }
  template <class T> T take(const char *k, T v) { int a = find(space + "." + k); if (a && get(a + 1) == sizeof(T)) eeprom_read_block(&v, (void *)(a + 2 + get(a)), sizeof(T)); return v; }
public:
  bool begin(const char *name, bool readOnly = false) { space = name; look = readOnly; return true; } void end() {}
  bool isKey(const char *k) { return find(space + "." + k); } bool remove(const char *k) { int a = find(space + "." + k); if (a) cut(a); return a; }
  bool clear() { String p = space + "."; for (int a = FROM; full(a);) { bool mine = true; for (unsigned i = 0; i < p.length(); i++) if (get(a + 2 + i) != (uint8_t)p[i]) mine = false; if (mine) cut(a); else a = next(a); } return true; }
#define BZ_KIND(N, T) size_t put##N(const char *k, T v) { return put(k, &v, sizeof v); } T get##N(const char *k, T v = 0) { return take<T>(k, v); }
  BZ_KIND(Int, long) BZ_KIND(UInt, unsigned long) BZ_KIND(Long, long) BZ_KIND(ULong, unsigned long) BZ_KIND(Short, short) BZ_KIND(UShort, uint16_t) BZ_KIND(Char, int8_t) BZ_KIND(UChar, uint8_t) BZ_KIND(Float, float) BZ_KIND(Double, float) BZ_KIND(Long64, int64_t) BZ_KIND(ULong64, uint64_t)
  size_t putBool(const char *k, bool v) { return putUChar(k, v); } bool getBool(const char *k, bool v = false) { return getUChar(k, v); }
  size_t putString(const char *k, const String &v) { return put(k, v.c_str(), v.length() + 1); }
  String getString(const char *k, const String &v = String()) { int a = find(space + "." + k); if (!a) return v; String s; for (int p = a + 2 + get(a); get(p); p++) s += (char)get(p); return s; }
  size_t putBytes(const char *k, const void *v, size_t n) { return put(k, v, n); }
  size_t getBytes(const char *k, void *v, size_t n) { int a = find(space + "." + k); if (!a || get(a + 1) > n) return 0; eeprom_read_block(v, (void *)(a + 2 + get(a)), get(a + 1)); return get(a + 1); }
};
`
