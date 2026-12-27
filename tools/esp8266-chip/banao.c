// The ESP8266 for Banao: takes the place of main.c. Banao's circuit leads its own clock; this file tells it about every change
// of a pin, and asks it for voltages and for the parts on the two-wire bus. Time is counted in ticks of 160 MHz.
#include "emu.h"
#include "net.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdarg.h>

#define HOST(name) __attribute__((import_module("env"), import_name(#name))) name
#define SHOW(name) __attribute__((export_name(#name))) name
void HOST(host_log)(const char *text, int len);
// drive: 0 low, 1 high, 2 nothing, 3 pull-up
void HOST(host_pin)(int pin, int drive, double tick);
double HOST(host_volts)(int pin);
void HOST(host_serial)(int byte, double tick);
void HOST(host_reset)(void);
// One of the first functions of `places` begins: its first two arguments, and where the sketch called it
void HOST(host_call)(int which, uint32_t a, uint32_t b, uint32_t from);
int HOST(host_i2c_open)(int bus, uint32_t address, int read);
int HOST(host_i2c_write)(uint32_t byte);
int HOST(host_i2c_read)(void);
void HOST(host_i2c_stop)(void);
/// The program has dealt with what another board said or asked on the two-wire bus
void HOST(host_i2c_done)(void);
// The network (`own`: that of the board itself): packets out, and a chance for packets to come in (`packet_in`)
void HOST(host_packet)(const uint8_t *data, int len, double tick, int own);
void HOST(host_packets)(double tick);
// A radio frame for another board (ESP-NOW). 1: a board with that address heard it.
int HOST(host_air)(const uint8_t *frame, int len, double tick);

// wasi-libc's jumps need this tag
__asm__(".tagtype __c_longjmp i32\n.globl __c_longjmp\n__c_longjmp:\n");
enum { AGAIN_SOFT = 3, AGAIN_POWER = 10, AGAIN_BUTTON, AGAIN_WATCHDOG, HALTED, ASLEEP };
// The order is that of CALLS_8266 in src/compiler/elf.ts. The names of net.c follow, and then those from TWI_ADDRESS on.
enum { SETUP, DELAY, PIN_MODE, ANALOG_READ, TWI_INIT, TWI_WRITE, TWI_READ, ADC, ADC_FAST, DELAY_US, MICROS, MILLIS, DIGITAL_READ, LOOP, SCAN,
    SAFE_BUFFERS, SAFE_RESET, SAFE_STATE, SAFE_FLUSH, SAY_ROOM, SAY_DONE, SEND_FROM, SEND_DONE, GET_ROOM, GET_DONE, HEAR_FROM, HEAR_DONE, MALLOC, REALLOC, SLEEP, SLEEP_SOON, SLEEP_NOW, TWI_ADDRESS, TWI_ON_RX, TWI_ON_TX, TWI_SLAVE, TWI_TRANSMIT, OWN };

#define US 160ull
#define LOOP_REST (25 * US)
#define LONGEST_REST (50 * US)
#define PINS 17

int soc_pin_drive(int pin);
extern int pins_dirty;
static int said[PINS], halted, times;
static uint64_t target;
static uint32_t places[OWN], passed, line;
static uint8_t marks[(IRAM_SIZE + FLASHMAP_SIZE) / 8], lines[(IRAM_SIZE + FLASHMAP_SIZE) / 8];
static uint8_t levels[PINS + 1];                    // written by the page: 0, 1, or 2 for nobody
static uint8_t taken[PINS];
static uint32_t watched;
static uint64_t waits, looked;
static uint32_t sda = 4, scl = 5;
static uint32_t scan_done; static uint64_t scan_at, lost_at, wake_at;   // whom to tell what networks there are
static struct { uint32_t engine, in, in_size, in_at, in_n, out, out_size, out_at, out_n; } safe[4]; static unsigned safe_n;
static struct { uint32_t back, sp; } asked[8]; static unsigned asked_n;   // who waits for memory
uint32_t sketch_lo, sketch_span, sketch_at, sketch_to; uint8_t *sketch_map;
int stepping;
volatile int inputs_new;

static int64_t place_index(uint32_t pc) { return pc - IRAM_BASE < IRAM_SIZE ? (int64_t)(pc - IRAM_BASE) : pc - FLASHMAP_BASE < FLASHMAP_SIZE ? (int64_t)(IRAM_SIZE + pc - FLASHMAP_BASE) : -1; }
void mark_place(uint32_t pc) { int64_t i = place_index(pc); if (i >= 0) marks[i >> 3] |= (uint8_t)(1u << (i & 7)); }
bool place_marked(uint32_t pc) { int64_t i = place_index(pc); return i >= 0 && marks[i >> 3] >> (i & 7) & 1; }
bool step_place(uint32_t pc)
{
    int64_t i = place_index(pc);
    if (E.call_depth || pc == line || i < 0 || !(lines[i >> 3] >> (i & 7) & 1)) return false;
    line = pc; stepping = 0; E.stop = STOP_QUIT; return true;
}

static uint32_t place(void) { return IN_SKETCH(C.pc) ? C.pc : sketch_at; }
static uint32_t from(void) { uint32_t back = (C.a[0] & 0x3FFFFFFF) | 0x40000000; return IN_SKETCH(back - 3) ? back - 3 : sketch_to == C.pc ? sketch_at : 0; }
static bool give(uint32_t v) { C.a[2] = v; C.pc = C.a[0]; return true; }
/// The program waits at `pc`. It goes on there afterwards.
static bool rest(uint32_t pc, uint64_t ticks) { E.rest_pc = pc; E.rest_until = E.tick + ticks; return true; }
static uint32_t volts(int pin) { double v = host_volts(pin) / 3.3 * 1023 + 0.5; return v < 0 ? 0 : v > 1023 ? 1023 : (uint32_t)v; }

// The two-wire bus: the core moves both wires itself, bit by bit. Here the circuit gets whole bytes.
static bool twi(int read)
{
    uint32_t to = C.a[2], at = C.a[3], n = C.a[4], stop = C.a[5]; uint64_t bits = 11;
    uint32_t answer = 0;
    if (!host_i2c_open(0, to & 127, read)) answer = 2;
    else for (uint32_t i = 0; i < n; i++, bits += 9) { if (read) hle_wr8(at + i, (uint8_t)host_i2c_read()); else if (!host_i2c_write(hle_rd8(at + i))) { answer = 3; break; } }
    if (stop || answer) host_i2c_stop();
    give(answer); return rest(C.pc, bits * 10 * US);   // 100 kHz
}

// The other side of the bus: another board calls this one. On a real board the core watches both wires. Here whole bytes come, and
// the functions of the program run where the core runs them: when loop() gives the system a moment. The caller waits until then.
enum { SAYS = 1, ASKS };
static struct { uint32_t heard, asked; uint8_t own, on, mode, due, in[128], out[128]; unsigned in_n, out_n, out_at; } bus;
int SHOW(twi_listens)(int address) { return bus.on && !halted && address == bus.own; }
/// what: 0 is called to listen, 1 is called to speak, 2 a byte comes, 3 gives a byte, 4 the end. -1: the program is still busy, so ask again after host_i2c_done.
int SHOW(twi_hear)(int what, int value)
{
    if (bus.due) return -1;
    if (what == 2) { if (bus.mode != SAYS || bus.in_n == sizeof bus.in) return 0; bus.in[bus.in_n++] = (uint8_t)value; return 1; }
    if (what == 3) return bus.mode == ASKS && bus.out_at < bus.out_n ? bus.out[bus.out_at++] : 0xFF;
    if (bus.mode == SAYS) { bus.mode = 0; bus.due = SAYS; rom_wake_scheduler(); return what == 4 ? 0 : -1; }
    if (what == 1 && bus.mode != ASKS) { bus.mode = ASKS; bus.due = ASKS; bus.out_n = bus.out_at = 0; rom_wake_scheduler(); return -1; }
    if (what == 0) { bus.mode = SAYS; bus.in_n = 0; } else if (what == 4) bus.mode = 0;
    return 1;
}
static void bus_tell(void)
{
    uint32_t sp = C.a[1]; if (!bus.due || E.call_depth || C.ps & (PS_INTLEVEL | PS_EXCM) || !guest_ptr(sp - 256, 256)) return;
    uint32_t f = bus.due == SAYS ? bus.heard : bus.asked, args[2] = { sp - 128, bus.in_n };
    uint8_t kept[256]; hle_read(sp - 256, kept, 256); C.a[1] = sp - 256; hle_write(sp - 128, bus.in, sizeof bus.in);
    int waiting = C.waiting; C.waiting = 0; if (f) guest_call(f, bus.due == SAYS ? 2 : 0, args); C.waiting = waiting;
    hle_write(sp - 256, kept, 256); C.a[1] = sp;
    if (bus.due == ASKS && !bus.out_n) { bus.out_n = 1; bus.out[0] = 0; }   // as the core does
    bus.due = 0; host_i2c_done();
}

// A safe page (https) needs keys and a server with a certificate. Nothing leaves this machine, so the library's words go over
// the plain connection below: its two buffers are handed on as they are.
static bool safe_page(int which, uint32_t e, uint32_t b)
{
    if (which == SAFE_BUFFERS) {
        unsigned i = 0; while (i < safe_n && safe[i].engine != e) i++;
        if (i == safe_n) { if (safe_n == 4) { memmove(safe, safe + 1, sizeof safe[0] * 3); i = 3; } else safe_n++; }
        memset(&safe[i], 0, sizeof safe[i]); safe[i].engine = e; safe[i].in = b; safe[i].in_size = C.a[4]; safe[i].out = C.a[5]; safe[i].out_size = C.a[6]; return false;
    }
    for (unsigned i = 0; i < safe_n; i++) if (safe[i].engine == e) switch (which) {
    case SAFE_RESET: safe[i].in_at = safe[i].in_n = safe[i].out_at = safe[i].out_n = 0; return give(1);
    case SAFE_STATE: return give((safe[i].out_n ? 2 : 8) | (safe[i].in_n ? 16 : 4));
    case SAFE_FLUSH: return give(0);
    case SAY_ROOM: hle_wr32(b, safe[i].out_n ? 0 : safe[i].out_size); return give(safe[i].out_n ? 0 : safe[i].out);
    case SAY_DONE: safe[i].out_at = 0; safe[i].out_n = b; return give(0);
    case SEND_FROM: hle_wr32(b, safe[i].out_n); return give(safe[i].out_n ? safe[i].out + safe[i].out_at : 0);
    case SEND_DONE: safe[i].out_at += b; safe[i].out_n -= b; return give(0);
    case GET_ROOM: hle_wr32(b, safe[i].in_n ? 0 : safe[i].in_size); return give(safe[i].in_n ? 0 : safe[i].in);
    case GET_DONE: safe[i].in_at = 0; safe[i].in_n = b; return give(0);
    case HEAR_FROM: hle_wr32(b, safe[i].in_n); return give(safe[i].in_n ? safe[i].in + safe[i].in_at : 0);
    case HEAR_DONE: safe[i].in_at += b; safe[i].in_n -= b; return give(0);
    }
    return false;
}

bool place_hook(uint32_t pc)
{
    if (passed == pc) { passed = 0; return false; }
    for (unsigned i = 0; i < asked_n; i++) if (asked[i].back == pc && asked[i].sp == C.a[1]) { asked[i] = asked[--asked_n]; if (!C.a[2]) host_log("memory: full", 12); break; }
    if (net_hook(pc)) return true;
    int which = 0; while (which < OWN && places[which] != pc) which++;
    uint32_t a = C.a[2], b = C.a[3];
    switch (which) {
    case SETUP: case DELAY: case PIN_MODE: case ANALOG_READ: host_call(which, a, b, which == SETUP ? 0 : from()); return false;
    case LOOP: passed = pc; return rest(pc, LOOP_REST);
    case TWI_INIT: sda = a; scl = b; return false;
    case TWI_WRITE: return twi(0);
    case TWI_READ: return twi(1);
    case TWI_ADDRESS: bus.own = a & 127; return false;
    case TWI_ON_RX: bus.heard = a; return false;
    case TWI_ON_TX: bus.asked = a; return false;
    case TWI_SLAVE: bus.on = 1; return false;
    case TWI_TRANSMIT: if (b > sizeof bus.out) return give(1); if (bus.due != ASKS) return give(2); hle_read(a, bus.out, b); bus.out_n = b; return give(0);
    case ADC: return give(volts(17));
    case ADC_FAST: { uint32_t v = volts(17); for (uint32_t i = 0; i < b && i < 65536; i++) mem_st16(a + 2 * i, v); return give(0); }
    // Waiting without delay() keeps a real chip busy for nothing. Here the time just passes, and interrupts come all the same.
    case DELAY_US: if (a < 20 || E.call_depth) return false; give(0); return rest(C.pc, a * US);
    // The clock or a pin, again and again: the longer it has waited, the longer it rests before it looks again
    case MICROS: case MILLIS: case DIGITAL_READ: {
        if (E.call_depth || C.ps & (PS_EXCM | PS_INTLEVEL)) return false;
        uint64_t began = waits, last = looked, now = E.tick; looked = now;
        if (now > last + 8 * US) { waits = now; return false; }
        uint64_t r = (now - began) / 64; if (r > LONGEST_REST) r = LONGEST_REST;
        if (r < US) return false;
        passed = pc; looked = now + r; return rest(pc, r);
    }
    case SCAN: scan_done = b; scan_at = E.tick + 2100000 * US; return give(1);
    case MALLOC: case REALLOC:
        if (!(which == MALLOC ? a : b)) return false;
        if (asked_n == 8) asked_n = 0;
        asked[asked_n].back = C.a[0]; asked[asked_n++].sp = C.a[1]; if (!place_marked(C.a[0])) { mark_place(C.a[0]); cpu_forget(); }
        return false;
    // Deep sleep: only the clock goes on, and a note about it stays in the memory that never sleeps. At the end pin D0 (GPIO16) gives LOW for a moment, and a wire from there to RST starts the board again.
    case SLEEP: case SLEEP_SOON: { uint64_t us = (uint64_t)b << 32 | a; wake_at = us ? E.tick + us * US : 0; return false; }
    case SLEEP_NOW: hle_wr32(0x60001100, 5); longjmp(E.reset_jmp, ASLEEP);
    default: return which > SCAN && which < MALLOC ? safe_page(which, a, b) : false;
    }
}

static void tell(int pin, int drive, uint64_t tick)
{
    if (said[pin] == drive) return;
    said[pin] = drive; waits = tick; host_pin(pin, drive, (double)tick); levels[PINS] = 1; inputs_new = 1;
}
void pin_edge(int pin, int level, char mode) { (void)level; (void)mode; if (pin < 6 || pin > 11) tell(pin, soc_pin_drive(pin), E.tick); }
void inputs_take(void)
{
    inputs_new = 0; if (!levels[PINS]) return;
    levels[PINS] = 0;
    for (int p = 0; p < PINS; p++) if (levels[p] != taken[p]) {
        taken[p] = levels[p]; waits = E.tick; if (passed) E.rest_until = 0;   // no more resting: something has changed
        soc_set_input(p, levels[p] > 1 ? -1 : levels[p]);
    }
}
uint8_t spi1_byte(uint8_t out, unsigned bits, uint64_t *at, uint64_t half, int rest_level, int late)
{
    uint8_t in = 0;
    for (unsigned i = 0; i < bits; i++) {
        if (late) { *at += half; tell(14, !rest_level, *at); }   // the bit goes out with the first edge
        tell(13, out >> (7 - i) & 1, *at); *at += half;
        tell(14, rest_level == late, *at); in = (uint8_t)(in << 1 | (levels[12] == 1));
        if (!late) { *at += half; tell(14, rest_level, *at); }
    }
    return (uint8_t)(in << (8 - bits));
}

// Serial ports. Pins that somebody looks at get the bits as well: those wait in a list until their time.
typedef struct { uint64_t at; uint8_t pin, level; } bit_t;
static bit_t bits[4096]; static unsigned bit_first, bit_count;
int soc_uart_on_pad(int u);
void uart_tx_at(int u, uint8_t b, uint64_t tick, uint64_t bit)
{
    if (u == 0) host_serial(b, (double)tick);
    int pin = u ? 2 : 1; if (!u && said[15] == 1 && soc_pin_drive(15) == 1 && !soc_uart_on_pad(0)) pin = 15;
    if (!(watched >> pin & 1) || bit_count + 10 > 4096) return;
    for (unsigned i = 0; i < 10; i++) { bit_t *x = &bits[(bit_first + bit_count++) % 4096]; x->at = tick + i * bit; x->pin = (uint8_t)pin; x->level = i == 0 ? 0 : i == 9 ? 1 : b >> (i - 1) & 1; }
}
void uart_tx_byte(int u, uint8_t b) { if (u == 0) host_serial(b, (double)E.tick); }

// Messages of the simulation itself
static void say(const char *f, va_list v) { char b[600]; int n = vsnprintf(b, sizeof b, f, v); host_log(b, n < (int)sizeof b ? n : (int)sizeof b - 1); }
void ev_printf(const char *f, ...) { (void)f; }
void ev_log(const char *f, ...) { if (times++ < 40) { va_list v; va_start(v, f); say(f, v); va_end(v); } }
void ev_stage(int s) { E.stage = s; }
void emu_halt(const char *f, ...) { va_list v; va_start(v, f); say(f, v); va_end(v); longjmp(E.reset_jmp, HALTED); }
void emu_watchdog_reset(void) { longjmp(E.reset_jmp, AGAIN_WATCHDOG); }
void ctrace_log(uint32_t a, uint32_t b) { (void)a; (void)b; }
void mtrace_log(int w, uint32_t a, uint32_t v) { (void)w; (void)a; (void)v; }

static bool packet_out(void *x, const uint8_t *d, size_t n, bool own) { (void)x; host_packet(d, (int)n, (double)E.tick, own); return true; }
static bool air_out(void *x, const uint8_t *d, size_t n) { (void)x; return host_air(d, (int)n, (double)E.tick); }
static const net_backend_t backend = { packet_out, NULL, NULL, air_out, NULL };
bool net_knows(const uint8_t *ssid) { return !memcmp(ssid, "Banao-WiFi\0", 11); }
/// The answer to a search for networks: a list with one `struct bss_info`
static void service(void)
{
    net_service_guest(); bus_tell();
    uint32_t sp = C.a[1], done = scan_done; if (!done || E.tick < scan_at || E.call_depth || C.ps & (PS_INTLEVEL | PS_EXCM) || !guest_ptr(sp - 256, 256)) return;
    uint8_t kept[256], one[96] = {0}; hle_read(sp - 256, kept, 256); scan_done = 0;
    memcpy(one + 4, "\2EMU\0\1", 6); memcpy(one + 10, "Banao-WiFi", 10); one[42] = 10; one[43] = 1; one[44] = (uint8_t)-42; one[48] = 3;
    C.a[1] = sp - 256; hle_write(sp - 128, one, sizeof one);
    int waiting = C.waiting; C.waiting = 0; uint32_t args[2] = {sp - 128, 0}; guest_call(done, 2, args); C.waiting = waiting;
    hle_write(sp - 256, kept, 256); C.a[1] = sp;
}
/// A program that used up its stack ran over its own notes. The watchdog starts the board again after about 6 seconds.
void program_lost(void) { if (C.a[1] < 0x3FFFEFD0 && C.a[1] > 0x3FF00000) host_log("memory: stack", 13); if (!lost_at) lost_at = E.tick + 6000000 * US; }
void SHOW(air)(const uint8_t *d, int n) { net_air(d, (size_t)n); }
int SHOW(answers)(const uint8_t *mac) { return net_hears(mac); }
void SHOW(nth)(int n) { soc_nth = n; }
void SHOW(packet_in)(const uint8_t *d, int n, int own) { net_receive(E.boot_count, d, (size_t)n, own); }

// When the program gets a pause: at the end of a run, and each millisecond
void host_service(void)
{
    while (bit_count && bits[bit_first].at <= E.tick) { bit_t x = bits[bit_first]; bit_first = (bit_first + 1) % 4096; bit_count--; tell(x.pin, x.level, x.at); }
    static uint64_t polled; if (net_is_enabled() && (E.tick >= polled + 1000 * US || E.tick < polled)) {
        polled = E.tick;
        net_stats_t s = net_get_stats(); if (s.connected || s.own) { host_packets((double)E.tick); s = net_get_stats(); }
        if (s.rx_pending || s.tx_pending) rom_wake_scheduler();
    }
    if (lost_at && E.tick >= lost_at) emu_watchdog_reset();
    if ((scan_done && E.tick >= scan_at) || bus.due) rom_wake_scheduler();
    if (E.tick >= target) E.stop = STOP_QUIT;
    if (E.slice_end > target && E.tick < target) E.slice_end = target;
    if (bit_count && bits[bit_first].at < E.slice_end) E.slice_end = bits[bit_first].at > E.tick ? bits[bit_first].at : E.tick + 1;
}

static void start(int why)
{
    if (why != AGAIN_SOFT) { E.reset_reason = why == AGAIN_POWER ? 1 : why == AGAIN_WATCHDOG ? 4 : 2; soc_reset(why != AGAIN_POWER); E.tick_epoch = E.tick; E.cycles = 0; }
    E.boot_count++; E.call_depth = 0; E.fault_jmp = NULL; E.boot_cycles = E.cycles; E.rest_until = 0; passed = 0; sketch_at = 0; bit_count = 0; halted = 0; scan_done = 0; lost_at = 0; safe_n = asked_n = 0; memset(&bus, 0, sizeof bus);
    net_reset(E.boot_count); cpu_fetch_invalidate(); cpu_forget(); levels[PINS] = 1; inputs_new = 1; host_reset(); rom_boot();
}
void *SHOW(alloc)(int n) { return malloc(n ? (size_t)n : 1); }
void SHOW(release)(void *p, int n) { (void)n; free(p); }
uint8_t *SHOW(levels_at)(void) { inputs_new = 1; return levels; }
void SHOW(watch)(uint32_t low, uint32_t high) { (void)high; watched = low; }
void SHOW(stop)(void) { E.stop = STOP_QUIT; }
/// The program lies at the beginning of a flash memory of 4 MB
int SHOW(create)(const uint8_t *app, int n)
{
    E.chip_profile = chip_profile_find("esp8266"); E.flash_size = 4u << 20; E.flash = malloc(E.flash_size + 8); if (!E.flash || (uint32_t)n > E.flash_size) return 0;
    memset(E.flash, 0xFF, E.flash_size + 8); memcpy(E.flash, app, (size_t)n); E.flash_id = 0xEF | 0x40 << 8 | 22 << 16;
    for (int p = 0; p < PINS; p++) { said[p] = 9; levels[p] = taken[p] = 2; }
    rom_init(); soc_power_on(); return 1;
}
/// First the functions of `OWN`, then those of net.c in its order, then the lines, then what belongs to the sketch: begin, end, begin, end...
const char *net_name(int i);
void SHOW(places_at)(const uint32_t *p, int calls, int count, int ranges)
{
    char why[100];
    int nets = 0; while (*net_name(nets)) nets++;
    for (int i = 0; i < OWN; i++) { int at = i < TWI_ADDRESS ? i : i + nets; places[i] = at < calls ? p[at] : 0; if (places[i]) mark_place(places[i]); }
    net_clear_symbols(); for (int i = 0; i < nets && TWI_ADDRESS + i < calls; i++) if (p[TWI_ADDRESS + i]) net_set_symbol(net_name(i), p[TWI_ADDRESS + i]);
    if (net_enable(&backend, why, sizeof why)) {}
    E.guest_service = service;
    for (int i = calls; i < calls + count; i++) { int64_t at = place_index(p[i]); if (at >= 0) lines[at >> 3] |= (uint8_t)(1u << (at & 7)); }
    const uint32_t *r = p + calls + count; free(sketch_map); sketch_lo = ranges > 1 ? r[0] : 0; sketch_span = ranges > 1 ? r[ranges - 1] - r[0] : 0; sketch_map = calloc(sketch_span / 8 + 1, 1);
    for (int i = 0; i + 1 < ranges; i += 2) for (uint32_t a = r[i] - sketch_lo; a < r[i + 1] - sketch_lo; a++) sketch_map[a >> 3] |= (uint8_t)(1u << (a & 7));
}
static int run_as(double tick, int again)
{
    target = (uint64_t)tick; E.stop = 0;
    volatile int code = again;
    int came = setjmp(E.reset_jmp); if (came) code = came;
    if (code == HALTED) halted = HALTED; else if (code == ASLEEP) { halted = ASLEEP; for (int p = 0; p < PINS; p++) if (p < 6 || p > 11) tell(p, p == 16 ? 1 : 2, E.tick); } else if (code) start(code);
    if (halted == ASLEEP && wake_at && target >= wake_at) { if (said[16]) { tell(16, 0, wake_at); wake_at += 1000 * US; } else { tell(16, 1, wake_at); wake_at = 0; } }
    if (halted) { E.tick = target; return 0; }
    if (E.tick >= target || E.stop) return 0;
    E.slice_end = E.tick + 1; soc_schedule(); cpu_run(0); return 0;
}
void SHOW(boot)(void) { run_as((double)E.tick, AGAIN_POWER); }
void SHOW(reset)(void) { run_as((double)E.tick, AGAIN_BUTTON); }
int SHOW(run_until)(double tick) { return run_as(tick, 0); }
double SHOW(cycles)(void) { return (double)E.tick; }
uint32_t SHOW(pc)(int core) { (void)core; return C.pc; }
uint32_t SHOW(sketch_pc)(void) { return place(); }
void SHOW(step_line)(int on) { stepping = on; }
int SHOW(is_stepping)(void) { return stepping; }
uint32_t SHOW(line_at)(void) { return line; }
int SHOW(is_halted)(void) { return halted; }
uint32_t SHOW(wire)(void) { return sda << 8 | scl; }
void SHOW(serial_in)(int port, const uint8_t *d, int n) { soc_uart_rx(port, d, n); }
