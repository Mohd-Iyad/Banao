//! The classic ESP32 for Banao. Banao's circuit leads its own clock; this module tells it about every change of a pin at the
//! exact cycle, and asks it for voltages and for the parts on the I2C bus. Everything happens inside `run`, on one thread.
use esp_periph::i2c::I2cDevice;
use esp_soc::{board::{BoardEdge, SpiPins}, nat::Nat, uart::{UartInput, UartRoute}, wifi::{sta::StaConfig, ApConfig}, BoardModel, Machine, SocBus, Stop};
use std::{cell::UnsafeCell, collections::VecDeque, sync::Mutex, sync::atomic::{AtomicBool, AtomicU64, Ordering::Relaxed}};

mod page;
use page::{station, Page, NTH};

#[link(wasm_import_module = "env")]
extern "C" {
    fn host_log(ptr: *const u8, len: usize);
    /// drive: 0 low, 1 high, 2 nothing, 3 pull-up, 4 pull-down, from 4096 a voltage in millivolts
    fn host_pin(pin: u32, drive: u32, cycle: f64);
    fn host_volts(pin: u32) -> f32;
    /// A byte for the USB cable
    fn host_serial(byte: u32, cycle: f64);
    fn host_i2c_open(bus: u32, address: u32, read: u32) -> u32;
    /// The chip starts again
    fn host_reset();
    /// A radio frame for another board (ESP-NOW). 1: a board with that address heard it.
    fn host_air(ptr: *const u8, len: usize, cycle: f64) -> u32;
    /// One of the functions that `places` names begins: its first two arguments, and the place in the sketch that led to it (0: none)
    fn host_call(which: u32, a: u32, b: u32, from: u32);
    fn host_i2c_write(byte: u32) -> u32;
    fn host_i2c_read() -> u32;
    fn host_i2c_stop();
    /// Sound that went out over I2S: the pins (8 bits each: data, bit clock, word clock; 255: none), the rate, and the samples
    fn host_sound(pins: u32, rate: u32, ptr: *const i16, count: usize);
    /// What the phone sees of Bluetooth LE, as a line of text
    fn host_ble(ptr: *const u8, len: usize);
    /// Bluetooth serial (the library BluetoothSerial). kind: 0 bytes for the phone, 1 it begins and this is its name, 2 it sends the phone away, 3 it ends
    fn host_spp(kind: u32, ptr: *const u8, len: usize);
}
fn log(s: &str) { unsafe { host_log(s.as_ptr(), s.len()) } }

const PINS: usize = 40;
/// Cycles in a second and a microsecond, and half a bit on the SPI wires
const HZ: f64 = 240e6;
const US: f64 = 240.0;
const SPI_HALF: u64 = 60;
/// Written by the page at any time, also from inside a callback: 0 low, 1 high, 2 nobody drives it. The last one says that there is something new.
struct Levels(UnsafeCell<[u8; PINS + 1]>);
unsafe impl Sync for Levels {}
static LEVELS: Levels = Levels(UnsafeCell::new([2; PINS + 1]));

/// Pins where somebody looks at the bits of the serial ports
static WATCHED: AtomicU64 = AtomicU64::new(0);

#[derive(Clone, Copy)]
struct Wave { hz: f64, duty: u32, period: f64, high: f64, begin: f64, edge: u64, up: bool }
/// A byte that comes in bit by bit: the pin, the length of a bit, when to look next, how many bits, and what they were
#[derive(Clone, Copy, Default)]
struct Hear { pin: Option<u8>, baud: u32, bit: f64, next: f64, count: u32, byte: u32 }
struct Banao {
    now: u64, drive: [u16; PINS], seen: [u8; PINS], wave: [Option<Wave>; PINS], waves: u64, edges: Vec<BoardEdge>, free: Vec<u8>,
    hear: [Hear; 3], heard: Vec<UartInput>, senders: u64,
    /// Bits of the serial ports that still have to go out: when, on which pins, and the level
    say: VecDeque<(u64, u64, bool)>, said: [u64; 3],
    /// SPI: the clock's resting level, bits are read at the second edge, the lowest bit goes first (out, in)
    spi: (bool, bool, (bool, bool)),
}
impl Banao {
    fn new() -> Self { Self { now: 0, drive: [2; PINS], seen: [2; PINS], wave: [None; PINS], waves: 0, edges: Vec::new(), free: Vec::new(), hear: Default::default(), heard: Vec::new(), senders: 0, say: VecDeque::new(), said: [0; 3], spi: Default::default() } }
    fn level(pin: usize) -> u8 { unsafe { std::ptr::read_volatile((LEVELS.0.get() as *const u8).add(pin)) } }
    fn tell(&mut self, pin: usize, drive: u16, cycle: u64) {
        if pin >= PINS || self.drive[pin] == drive { return; }
        self.drive[pin] = drive;
        unsafe { let news = (LEVELS.0.get() as *mut u8).add(PINS); if std::ptr::read_volatile(news) != 1 { std::ptr::write_volatile(news, 2); } }
        unsafe { host_pin(pin as u32, drive as u32, cycle as f64) }
    }
    fn tell_all(&mut self, pins: u64, high: bool, cycle: u64) { let mut left = pins; while left != 0 { self.tell(left.trailing_zeros() as usize, high as u16, cycle); left &= left - 1; } }
    fn look(&mut self, cycle: u64) {
        if Self::level(PINS) == 0 { return; }
        unsafe { std::ptr::write_volatile((LEVELS.0.get() as *mut u8).add(PINS), 0) }
        for pin in 0..PINS {
            // A pin that the chip drives itself reads its own level
            let level = if self.drive[pin] < 2 { 2 } else { Self::level(pin) };
            if level == self.seen[pin] { continue; }
            self.seen[pin] = level;
            if level < 2 { self.edges.push(BoardEdge { cycle, pin: pin as u8, level: level == 1 }); } else { self.free.push(pin as u8); }
            for h in &mut self.hear { if h.pin == Some(pin as u8) && level == 0 && h.count == 0 && h.bit > 0.0 { h.count = 1; h.byte = 0; h.next = cycle as f64 + 1.5 * h.bit; } }
        }
    }
    fn listen(&mut self, cycle: u64) {
        for h in &mut self.hear {
            while h.count > 0 && h.next <= cycle as f64 {
                let Some(pin) = h.pin else { h.count = 0; break };
                let high = Self::level(pin as usize) == 1;
                if h.count <= 8 { h.byte |= (high as u32) << (h.count - 1); h.count += 1; h.next += h.bit; }
                else { h.count = 0; if high { self.heard.push(UartInput::new(pin, h.baud, vec![h.byte as u8])); } }
            }
        }
    }
}
impl BoardModel for Banao {
    fn name(&self) -> &'static str { "banao" }
    fn uses_uart_pins(&self) -> bool { true }
    fn air(&mut self, frame: &[u8], cycle: u64) -> bool { unsafe { host_air(frame.as_ptr(), frame.len(), cycle as f64) != 0 } }
    fn uses_spi_pins(&self) -> bool { true }
    fn uarts_at(&mut self, routes: &[UartRoute]) {
        self.senders = routes.iter().fold(0, |all, r| all | r.tx_pins);
        self.tell_all(self.senders, true, self.now);
        for (h, r) in self.hear.iter_mut().zip(routes) {
            let baud = r.baud.unwrap_or(0);
            // Port 0 hears the USB cable
            let pin = r.rx_pin.filter(|&p| (p as usize) < PINS && !(r.port == 0 && p == 3));
            if h.pin != pin || h.baud != baud { *h = Hear { pin, baud, bit: if baud > 0 { HZ / baud as f64 } else { 0.0 }, ..Default::default() }; }
        }
    }
    fn uart_tx(&mut self, cycle: u64, route: UartRoute, byte: u8) {
        if route.port == 0 { unsafe { host_serial(byte as u32, cycle as f64) } }
        let pins = route.tx_pins & WATCHED.load(Relaxed); let Some(baud) = route.baud.filter(|&b| b > 0) else { return };
        if pins == 0 { return; }
        let bit = HZ / baud as f64; let begin = self.said[route.port].max(cycle + 1);
        for (i, high) in std::iter::once(false).chain((0..8).map(|i| byte >> i & 1 == 1)).chain([true]).enumerate() {
            let at = begin + (i as f64 * bit) as u64; let to = self.say.partition_point(|x| x.0 <= at);
            self.say.insert(to, (at, pins, high));
        }
        self.said[route.port] = begin + (10.0 * bit) as u64;
    }
    fn uart_rx(&mut self, _: u64) -> Vec<UartInput> { std::mem::take(&mut self.heard) }
    fn guest_reset(&mut self, cycle: u64, _: u32) {
        *SPP.lock().unwrap() = Spp::new();
        self.wave = [None; PINS]; self.waves = 0; self.senders = 0; self.say.clear(); self.said = [0; 3]; self.seen = [2; PINS]; self.hear = Default::default();
        for pin in 0..PINS { self.tell(pin, 2, cycle); }
        unsafe { host_reset() }
    }
    fn spi_mode(&mut self, rest: bool, late: bool, low_first: (bool, bool)) { self.spi = (rest, late, low_first); }
    /// Each bit goes to the circuit, so a shift register or a card reader works as with a program that moves the pins itself
    fn spi_transfer_pins(&mut self, _: u8, pins: SpiPins, tx: &[u8], rx_len: usize) -> Vec<u8> {
        let (rest, late, low) = self.spi; let mut at = self.now; let mut rx = Vec::with_capacity(rx_len);
        for i in 0..tx.len().max(rx_len) {
            let out = tx.get(i).copied().unwrap_or(0xff); let mut back = 0;
            for n in 0..8 {
                let high = out >> (if low.0 { n } else { 7 - n }) & 1 == 1;
                // Late: the bit goes out with the first edge and is read at the second one
                if late { at += SPI_HALF; self.tell_all(pins.sclk, !rest, at); }
                self.tell_all(pins.mosi, high, at); at += SPI_HALF;
                self.tell_all(pins.sclk, rest == late, at);
                back |= (pins.miso.is_some_and(|p| Self::level(p as usize) == 1) as u8) << (if low.1 { n } else { 7 - n });
                if !late { at += SPI_HALF; self.tell_all(pins.sclk, rest, at); }
            }
            if i < rx_len { rx.push(back); }
        }
        rx
    }
    fn rmt_frame(&mut self, pin: u8, bits: &[bool]) {
        let mut at = self.now as f64;
        for &bit in bits { self.tell(pin as usize, 1, at as u64); self.tell(pin as usize, 0, (at + if bit { 0.8 } else { 0.4 } * US) as u64); at += 1.25 * US; }
    }
    fn pads_at(&mut self, cycle: u64, pad: &dyn Fn(u8) -> (u16, Option<(f64, u32)>)) {
        self.now = self.now.max(cycle);
        for pin in 0..PINS {
            if self.senders & 1 << pin != 0 { continue; }
            let (drive, pwm) = pad(pin as u8);
            match pwm.filter(|&(hz, duty)| hz > 0.0 && duty > 0 && duty < 65535) {
                Some((hz, duty)) => {
                    let old = self.wave[pin];
                    if old.is_some_and(|w| w.hz == hz && w.duty == duty) { continue; }
                    let period = HZ / hz;
                    // The new duty joins the wave that is running, so a fade does not start again each time
                    let begin = match old { Some(w) if w.hz == hz => w.begin, _ => cycle as f64 };
                    let high = period * duty as f64 / 65536.0;
                    let up = (cycle as f64 - begin) < high;
                    self.wave[pin] = Some(Wave { hz, duty, period, high, begin, edge: (if up { begin + high } else { begin + period }).max(cycle as f64 + 1.0) as u64, up });
                    self.waves |= 1 << pin; self.tell(pin, up as u16, cycle);
                }
                None => { self.wave[pin] = None; self.waves &= !(1 << pin);
                    // a program that switches a pin works, it does not wait. PWM and the serial port go on by themselves.
                    if self.drive[pin] != drive { WAITS.store(cycle, Relaxed); SERIAL_WAITS.store(false, Relaxed); }
                    self.tell(pin, drive, cycle);
                }
            }
        }
    }
    fn next_deadline(&self) -> Option<u64> {
        let mut left = self.waves; let mut best = self.say.front().map_or(u64::MAX, |x| x.0);
        while left != 0 { if let Some(w) = self.wave[left.trailing_zeros() as usize] { best = best.min(w.edge); } left &= left - 1; }
        for h in &self.hear { if h.count > 0 { best = best.min(h.next.ceil() as u64); } }
        (best < u64::MAX).then_some(best)
    }
    fn advance_to(&mut self, cycle: u64) {
        self.now = self.now.max(cycle);
        while let Some(at) = self.next_deadline().filter(|&at| at <= cycle) {
            while let Some(&(_, pins, high)) = self.say.front().filter(|x| x.0 <= at) { self.say.pop_front(); self.tell_all(pins, high, at); }
            let mut left = self.waves;
            while left != 0 {
                let pin = left.trailing_zeros() as usize; left &= left - 1;
                let Some(mut w) = self.wave[pin].filter(|w| w.edge <= at) else { continue };
                w.up = !w.up; if w.up { w.begin += w.period; }
                w.edge = ((if w.up { w.begin + w.high } else { w.begin + w.period }) as u64).max(at + 1);
                self.wave[pin] = Some(w); self.tell(pin, w.up as u16, at);
            }
            self.listen(at);
        }
        self.look(cycle);
    }
    fn take_edges(&mut self) -> Vec<BoardEdge> { std::mem::take(&mut self.edges) }
    fn released_inputs(&mut self) -> Vec<u8> { std::mem::take(&mut self.free) }
    fn i2c_devices(&mut self) -> Vec<(u8, u8, Box<dyn I2cDevice>)> { vec![(0, 0, Box::new(Wires(0))), (1, 0, Box::new(Wires(1)))] }
}
/// Every part on the two-wire bus: the circuit knows who answers
struct Wires(u32);
impl I2cDevice for Wires {
    fn start_address(&mut self, _: u8, address: u8, read: bool) -> bool { unsafe { host_i2c_open(self.0, address as u32, read as u32) != 0 } }
    fn write(&mut self, b: u8) -> bool { unsafe { host_i2c_write(b as u32) != 0 } }
    fn read(&mut self) -> u8 { unsafe { host_i2c_read() as u8 } }
    fn stop(&mut self) { unsafe { host_i2c_stop() } }
}

const PASSWORD: &str = "practice";

/// Addresses that belong to the sketch: begin, end, begin, end...
static SKETCH: Mutex<Vec<u32>> = Mutex::new(Vec::new());
fn in_sketch(pc: u32) -> bool { let s = SKETCH.lock().unwrap(); s.partition_point(|&x| x <= pc) & 1 == 1 }
/// The place in the sketch that led to where the processor is now, or 0. Follows the calls back, through the registers and then through the stack.
fn place(cpu: &xtensa_lx7::Cpu, bus: &mut esp32::bus::SocBus, entering: bool) -> u32 {
    use xtensa_lx7::bus::Bus;
    if in_sketch(cpu.pc) { return cpu.pc; }
    let ar = |base: u32, n: u32| cpu.ar[((base * 4 + n) & 63) as usize];
    let mut base = cpu.windowbase; let mut live = true;
    let (mut a0, mut sp) = if entering { let inc = cpu.ps >> 16 & 3; (ar(base, inc * 4), 0) } else { (ar(base, 0), ar(base, 1)) };
    let mut first = entering;
    for _ in 0..40 {
        let from = (a0 & 0x3fff_ffff | 0x4000_0000).wrapping_sub(3);
        if a0 == 0 { return 0; }
        if in_sketch(from) { return from; }
        if live {
            if !first { base = (base + 16 - (a0 >> 30)) & 15; }
            first = false;
            if cpu.windowstart >> base & 1 == 1 { a0 = ar(base, 0); sp = ar(base, 1); continue; }
            live = false;
        }
        if !(0x3ffa_e000..0x4000_0000).contains(&sp) { return 0; }
        let (Ok(next), Ok(up)) = (bus.read32(sp - 16), bus.read32(sp - 12)) else { return 0 };
        a0 = next; sp = up;
    }
    0
}

pub struct Chip { m: esp32::Machine }
#[no_mangle] pub extern "C" fn alloc(len: usize) -> *mut u8 { let mut v = vec![0u8; len.max(1)]; let p = v.as_mut_ptr(); std::mem::forget(v); p }
/// # Safety
/// `p` comes from `alloc` with the same length
#[no_mangle] pub unsafe extern "C" fn release(p: *mut u8, len: usize) { drop(Vec::from_raw_parts(p, len.max(1), len.max(1))); }
#[no_mangle] pub extern "C" fn levels() -> *mut u8 { LEVELS.0.get() as *mut u8 }
#[no_mangle] pub extern "C" fn watch(low: u32, high: u32) { WATCHED.store(low as u64 | (high as u64) << 32, Relaxed); }
#[no_mangle] pub extern "C" fn stop() { esp_soc::STOP.store(true, Relaxed); }
#[no_mangle] pub extern "C" fn create(jit: u32, seconds: f64, cpi: u32, quantum: u32, nth: u32) -> *mut Chip {
    NTH.store(nth as u8, Relaxed);
    std::panic::set_hook(Box::new(|info| log(&format!("panic: {info}"))));
    let mut m = esp32::machine([0x24, 0x6f, 0x28, 0, 0x11, 0x22 + 0x11 * nth as u8], 4 << 20);
    m.bus.board = Box::new(Banao::new());
    m.bus.periph.outside = true;
    m.bus.periph.adc.analog.host = Some(|pin| unsafe { host_volts(pin as u32) });
    m.bus.attach_board_devices();
    m.bus.set_flash_size(4 << 20);
    m.rt.enabled = false; m.console.mask = 0;
    let wifi = ApConfig { ssid: "Banao-WiFi".into(), psk: Some(PASSWORD.into()), epoch_s: Some(seconds as u64), sta_ip: Some(station()), ..ApConfig::parse("").unwrap() };
    let _ = m.bus.attach_wifi(wifi, None);
    let _ = m.bus.attach_nat(Some(Nat::with_transport(false, Box::new(Page { own: false }))), true);
    for core in &mut m.cores { xtensa_lx7::Core::set_jit(core, jit != 0); }
    if cpi > 0 { let _ = m.set_approximate_jit_timing(cpi, quantum); }
    Box::into_raw(Box::new(Chip { m }))
}
/// # Safety
/// `c` comes from `create`
#[no_mangle] pub unsafe extern "C" fn delete(c: *mut Chip) { drop(Box::from_raw(c)); }
/// kind: 0 ROM, 1 bootloader, 2 table of parts, 3 the program
/// # Safety
/// `c` comes from `create`, `p` from `alloc`
#[no_mangle] pub unsafe extern "C" fn load(c: *mut Chip, kind: u32, p: *const u8, len: usize) -> u32 {
    let data = std::slice::from_raw_parts(p, len);
    match esp_soc::LoadKind::try_from(kind).map_err(|e| e.to_string()).and_then(|k| (*c).m.load_input(k, data)) { Ok(()) => 1, Err(e) => { log(&e); 0 } }
}
/// # Safety
/// `c` comes from `create`, `p` from `alloc`
#[no_mangle] pub unsafe extern "C" fn load_at(c: *mut Chip, at: u32, p: *const u8, len: usize) -> u32 { (*c).m.write_flash(at as usize, std::slice::from_raw_parts(p, len)).is_ok() as u32 }
/// # Safety
/// `c` comes from `create`
#[no_mangle] pub unsafe extern "C" fn boot(c: *mut Chip) { (*c).m.boot_rom(); }
/// The button on the board, or power that comes back
/// # Safety
/// `c` comes from `create`
#[no_mangle] pub unsafe extern "C" fn reset(c: *mut Chip) { let m = &mut (*c).m; DELAYS.lock().unwrap().clear(); m.bus.request_reset(1); m.reboot(); }
/// The pins that a two-wire bus is on: SDA in the upper half, SCL in the lower half
/// # Safety
/// `c` comes from `create`
#[no_mangle] pub unsafe extern "C" fn wire(c: *const Chip, bus: u32) -> u32 {
    let m = &(*c).m; m.bus.periph.i2c[bus as usize & 1].pins().map_or(0xffff, |(sda, scl)| (sda as u32) << 8 | scl as u32)
}
/// The functions after those that the page hears about. The order is that of CALLS in src/compiler/elf.ts.
/// A safe page (https) needs keys and a server with a certificate. Nothing leaves this machine, so the library's own words go
/// over the plain connection below: its functions for the safe part send the core on to the plain ones.
const TOLD: usize = 6;
const PLAIN: [usize; 3] = [13, 14, 15];
/// Memory that no Arduino program uses (RTC slow memory), for bytes that are only counted
const SPARE: u32 = 0x5000_1000;
const SPARE_SIZE: u32 = 1024;
/// MSG_PEEK | MSG_DONTWAIT
const LOOK: u32 = 9;
/// MBEDTLS_ERR_NET_RECV_FAILED, and MBEDTLS_ERR_SSL_PEER_CLOSE_NOTIFY: how a safe page ends
const NET_RECV_FAILED: i32 = -0x4c;
const CLOSED: i32 = -0x7880;
/// The first function of Bluetooth serial
const SPP_FIRST: usize = 22;
/// The half of the chip that runs the sketch, by its number
const APP_CPU: u32 = 0xabab;
/// Since when the program does nothing but look at the clock or a pin, and when it last looked. A pin that changes starts this again.
static WAITS: AtomicU64 = AtomicU64::new(0);
static LOOKED: AtomicU64 = AtomicU64::new(0);
/// Cycles between two looks that still are the same waiting, and the longest rest: 20 microseconds
const BUSY: u64 = 1200;
const LONGEST_REST: u64 = 4800;
/// A program that asks for microseconds or looks at a pin wants to be exact: 10 of them
const SHORTEST_REST: u64 = 2400;
/// A rest is this part of the time waited so far
const SLOWLY: u64 = 128;
/// A program that does more than IDLE instructions between two looks works, and only looks up now and then. It does not rest.
const IDLE: u64 = 120;
static STEPS: AtomicU64 = AtomicU64::new(0);
/// The clock of the system interrupts every program 1,000 times a second, and that is no work of the program. One gap up to TICK is let pass, and then none for a while.
static TICKED: AtomicU64 = AtomicU64::new(0);
const TICK: u64 = 12_000;
const TICK_EVERY: u64 = 160_000;
/// uartAvailable, uartReadBytes and yield. With nothing at the serial port the program waits, and what yield does is no work of the program.
const SERIAL: usize = 36;
/// One look there takes about 3,000 cycles, and loop() has a rest of its own, so more may lie between two of them, and a rest may be longer: a byte that comes in ends it
const SERIAL_BUSY: u64 = 10_000;
const SERIAL_REST: u64 = 24_000;
/// What the program did before this look, in instructions
static SERIAL_DID: AtomicU64 = AtomicU64::new(0);
/// Reading the clock itself takes up to this many instructions: it waits until the clock is ready
const CLOCK: u64 = 128;
static SERIAL_WAITS: AtomicBool = AtomicBool::new(false);
/// Is this still the same waiting?
fn same_wait(now: u64) -> bool {
    let gap = now.saturating_sub(LOOKED.load(Relaxed));
    if gap <= if SERIAL_WAITS.load(Relaxed) { SERIAL_BUSY } else { BUSY } { return true; }
    if gap <= TICK && now - TICKED.load(Relaxed).min(now) > TICK_EVERY { TICKED.store(now, Relaxed); return true; }
    WAITS.store(now, Relaxed); SERIAL_WAITS.store(false, Relaxed); false
}
fn rest_a_while(places: &mut esp_soc::machine::Places, now: u64, longest: u64, did: u64) {
    let longest = if did > IDLE { 0 } else { longest };
    let began = WAITS.load(Relaxed); if now > began { places.until = places.until.max(now + ((now - began) / SLOWLY).min(longest)); }
    LOOKED.store(places.until.max(now), Relaxed);
}
/// Who waits in delayMicroseconds, by its stack, and until when
static DELAYS: Mutex<Vec<(u32, u64)>> = Mutex::new(Vec::new());
static SAFE: Mutex<Vec<(u32, u32)>> = Mutex::new(Vec::new());
/// Bluetooth serial: is it on, is a phone there, and what the phone sent. The radio of the older Bluetooth is not simulated, so the
/// library's functions end here.
struct Spp { on: bool, phone: bool, got: VecDeque<u8> }
impl Spp { const fn new() -> Self { Self { on: false, phone: false, got: VecDeque::new() } } }
static SPP: Mutex<Spp> = Mutex::new(Spp::new());
const SPP_MOST: usize = 4096;
fn spp_call(cpu: &mut xtensa_lx7::Cpu, bus: &mut esp32::bus::SocBus, which: usize, b: u32, c: u32) -> u32 {
    use xtensa_lx7::bus::Bus;
    let _ = cpu;
    let mut s = SPP.lock().unwrap();
    let tell = |kind: u32, bytes: &[u8]| unsafe { host_spp(kind, bytes.as_ptr(), bytes.len()) };
    match which {
        // begin(String): a short text is inside the String itself, and the top bit of its last byte says so
        0 => {
            let short = bus.read8(b + 15).unwrap_or(0) & 0x80 != 0;
            let from = if short { b } else { bus.read32(b).unwrap_or(0) };
            let name: Vec<u8> = (0..60).map_while(|i| bus.read8(from + i).ok().filter(|&c| c != 0)).collect();
            s.on = true; tell(1, if from == 0 || name.is_empty() { b"ESP32" } else { &name }); 1
        }
        1 => s.got.len() as u32,
        2 => s.got.pop_front().map_or(u32::MAX, u32::from),
        3 => s.got.front().map_or(u32::MAX, |&b| b as u32),
        4 | 5 => {
            if !s.on || !s.phone { return 0; }
            let bytes = if which == 4 { vec![b as u8] } else { (0..c.min(65536)).map_while(|i| bus.read8(b + i).ok()).collect() };
            tell(0, &bytes); bytes.len() as u32
        }
        6 | 7 => (s.on && s.phone) as u32,
        8 | 9 => { if s.on { tell(if which == 8 { 3 } else { 2 }, &[]); } let was = s.on; s.phone = false; if which == 8 { s.on = false; } s.got.clear(); was as u32 }
        10 => s.on as u32,
        11 => !(s.on && s.phone) as u32,
        12 => 1,
        _ => 0,
    }
}
fn called(cpu: &mut xtensa_lx7::Cpu, bus: &mut esp32::bus::SocBus, places: &mut esp_soc::machine::Places, which: Option<usize>) -> bool {
    use xtensa_lx7::{bus::Bus, Core};
    let Some(which) = which else {
        // back in the caller, which used call8, the only way the compiler calls
        let got = cpu.get_ar(10) as i32;
        if cpu.pc == places.mended[4] { if cpu.prid == APP_CPU { STEPS.store(cpu.insn_count().saturating_sub(SERIAL_DID.load(Relaxed)), Relaxed); LOOKED.store(bus.cycles(), Relaxed); } return false; }
        if places.mended[2..4].contains(&cpu.pc) {
            let now = bus.cycles(); if cpu.prid != APP_CPU { return false; }
            SERIAL_WAITS.store(got == 0, Relaxed); STEPS.store(cpu.insn_count(), Relaxed);
            if got == 0 { rest_a_while(places, now, SERIAL_REST, SERIAL_DID.load(Relaxed)); } else { WAITS.store(now, Relaxed); LOOKED.store(now, Relaxed); }
            return false;
        }
        if cpu.pc == places.mended[0] { if got < 0 { cpu.set_ar(10, 0); } } else if got == NET_RECV_FAILED { cpu.set_ar(10, CLOSED as u32); }
        return false;
    };
    let first = (cpu.ps >> 16 & 3) as u8 * 4 + 2;
    let (a, b) = (cpu.get_ar(first), cpu.get_ar(first + 1));
    if which < TOLD { let from = place(cpu, bus, true); unsafe { host_call(which as u32, a, b, from) }; return false; }
    let line = || SAFE.lock().unwrap().iter().find(|l| l.0 == a).map(|l| l.1);
    match which {
        6 => { let mut all = SAFE.lock().unwrap(); all.retain(|l| l.0 != a); all.push((a, b)); false }
        7..=9 => { Core::return_from_stub(cpu, bus, 0); true }
        10..=12 => {
            let Some(to) = line() else { return false };
            let target = places.calls[PLAIN[which - 10]]; if target == 0 { return false }
            if which == 12 {
                places.mended[0] = Core::return_address(cpu, bus);
                let socket = bus.read32(to).unwrap_or(0);
                for (i, v) in [socket, SPARE, SPARE_SIZE, LOOK].into_iter().enumerate() { cpu.set_ar(first + i as u8, v); }
            } else { if which == 11 { places.mended[1] = Core::return_address(cpu, bus); } cpu.set_ar(first, to); }
            cpu.pc = target; true
        }
        // The practice Wi-Fi takes any password, so nobody has to write a real one: wifi_sta_config_t has it after a name of 32 bytes
        16 if a == 0 => { for i in 0..64 { let _ = bus.write8(b + 32 + i, *PASSWORD.as_bytes().get(i as usize).unwrap_or(&0)); } false }
        // The board makes a Wi-Fi of its own: somebody joins it, to visit the board. wifi_ap_config_t: name, password, length of the name, channel, kind of lock.
        16 if a == 1 => {
            let size = bus.read8(b + 96).unwrap_or(0) as u32; let mut text = |from: u32, most: u32| -> String { String::from_utf8_lossy(&(0..most).map_while(|i| bus.read8(b + from + i).ok().filter(|&c| c != 0)).collect::<Vec<u8>>()).into_owned() };
            let ssid = text(0, if size > 0 { size.min(32) } else { 32 }); let psk = text(32, 64); let open = bus.read32(b + 100).unwrap_or(0) == 0;
            let mut cfg = StaConfig::parse("ssid=x").unwrap(); cfg.ssid = ssid; cfg.psk = (!open && psk.len() >= 8).then_some(psk);
            let same = bus.periph.wifi.link.station().is_some_and(|s| s.cfg.ssid == cfg.ssid && s.cfg.psk == cfg.psk);
            if !cfg.ssid.is_empty() && !same && bus.attach_wifi_station(cfg).is_ok() { let _ = bus.attach_nat(Some(Nat::with_transport(false, Box::new(Page { own: true }))), false); }
            false
        }
        // Waiting without delay() keeps a real chip busy for nothing. Here it rests instead, and hears interrupts all the same.
        // The program stays at the door until its time is over, so an interrupt or another task can do its work meanwhile. Each task has its own stack.
        17 if a >= 20 && cpu.prid == APP_CPU => {
            let (now, task) = (bus.cycles(), cpu.get_ar(1)); let mut all = DELAYS.lock().unwrap();
            let end = match all.iter().find(|d| d.0 == task) { Some(d) => d.1, None => { if all.len() > 31 { all.remove(0); } let end = now + a as u64 * US as u64; all.push((task, end)); end } };
            if now < end { places.until = end; } else { all.retain(|d| d.0 != task); drop(all); Core::return_from_stub(cpu, bus, 0); }
            true
        }
        // millis, micros or digitalRead again and again: the program waits. The longer it has waited, the longer it rests before it looks again.
        18..=20 if cpu.prid == APP_CPU => {
            let now = bus.cycles(); let steps = cpu.insn_count(); let did = steps.saturating_sub(STEPS.swap(if which == 20 { steps } else { steps + CLOCK }, Relaxed));
            if same_wait(now) { rest_a_while(places, now, if which == 19 { LONGEST_REST } else { SHORTEST_REST }, did); } else { LOOKED.store(now, Relaxed); }
            false
        }
        // The key of a Wi-Fi password takes 4,096 rounds of arithmetic: a second and more on a slow computer. Here it is made in one go.
        21 => {
            let arg = |i: u8| cpu.get_ar(first + i); let (salt_len, rounds, to, len) = (arg(2).min(64), arg(3), arg(4), arg(5));
            if rounds > 10_000 || len > 64 { return false }
            let password: Vec<u8> = (0..64).map_while(|i| bus.read8(a + i).ok().filter(|&c| c != 0)).collect();
            let salt: Vec<u8> = (0..salt_len).map_while(|i| bus.read8(b + i).ok()).collect();
            for (i, v) in esp_periph::crypto::pbkdf2_sha1(&password, &salt, rounds, len as usize).into_iter().enumerate() { let _ = bus.write8(to + i as u32, v); }
            Core::return_from_stub(cpu, bus, 0); true
        }
        SERIAL.. => {
            if cpu.prid == APP_CPU { let now = bus.cycles(); same_wait(now); SERIAL_DID.store(cpu.insn_count().saturating_sub(STEPS.load(Relaxed)), Relaxed); LOOKED.store(now, Relaxed); places.mended[2 + (which - SERIAL).min(2)] = Core::return_address(cpu, bus); }
            false
        }
        SPP_FIRST.. => { let c = cpu.get_ar(first + 2); let got = spp_call(cpu, bus, which - SPP_FIRST, b, c); Core::return_from_stub(cpu, bus, got); true }
        _ => false,
    }
}
/// Bluetooth LE, before `boot`. `p`: the places that ble/vhci.rs needs, in the order of BLE in src/compiler/elf.ts, and the size of the first one
/// # Safety
/// `c` comes from `create`, `p` from `alloc`: numbers of 4 bytes
#[no_mangle] pub unsafe extern "C" fn bluetooth(c: *mut Chip, p: *const u32, n: usize) -> u32 {
    const NAMES: [&str; 18] = ["esp_bt_controller_init", "xTaskCreatePinnedToCore", "vTaskDelay", "_bt_controller_bss_start", "_bt_controller_bss_end", "esp_bt_controller_enable", "esp_vhci_host_register_callback",
        "esp_vhci_host_check_send_available", "esp_vhci_host_send_packet", "esp_bt_controller_get_status", "esp_bt_controller_rom_mem_release", "esp_bt_controller_disable", "esp_bt_controller_deinit",
        "esp_bt_controller_mem_release", "esp_bt_mem_release", "esp_ble_tx_power_get", "esp_ble_tx_power_set", ""];
    if n != NAMES.len() { return 0; }
    let mut elf = esp_soc::elf::Elf::default();
    for (i, name) in NAMES.iter().take(n - 1).enumerate() { let at = p.add(i).read_unaligned(); if at != 0 { elf.by_name.insert(name.to_string(), at); } }
    elf.symbol_sizes.insert(NAMES[0].into(), p.add(n - 1).read_unaligned());
    let bus = &mut (*c).m.bus;
    if let Err(e) = bus.enable_ble(&elf) { log(&e); return 0; }
    bus.ble_keep_log(); 1
}
/// What the phone does: `connect`, `disconnect`, or `att` with the bytes of one message
/// # Safety
/// `c` comes from `create`, `p` from `alloc`
#[no_mangle] pub unsafe extern "C" fn ble(c: *mut Chip, p: *const u8, len: usize) -> u32 {
    let text = std::str::from_utf8(std::slice::from_raw_parts(p, len)).unwrap_or("");
    let ok = match (*c).m.bus.ble_command(text) { Ok(()) => 1, Err(e) => { log(&e); 0 } };
    tell_ble(c); ok
}
unsafe fn tell_ble(c: *mut Chip) { while let Some(line) = (*c).m.bus.ble_log_take() { host_ble(line.as_ptr(), line.len()); } }
/// Bluetooth serial from the phone. kind: 0 bytes, 1 it connects, 2 it leaves
/// # Safety
/// `p` comes from `alloc`
#[no_mangle] pub unsafe extern "C" fn spp(kind: u32, p: *const u8, len: usize) {
    let mut s = SPP.lock().unwrap(); if !s.on { return; }
    match kind {
        0 => { let room = SPP_MOST - s.got.len().min(SPP_MOST); let new = std::slice::from_raw_parts(p, len.min(room)); if s.phone { s.got.extend(new); } }
        k => { s.phone = k == 1; s.got.clear(); }
    }
}
/// Where the program has its loop and functions to tell about, where its lines begin, and what belongs to the sketch
/// # Safety
/// `c` comes from `create`, `p` from `alloc`: numbers of 4 bytes
#[no_mangle] pub unsafe extern "C" fn places(c: *mut Chip, loop_pc: u32, rest: u32, p: *const u32, calls: usize, lines: usize, ranges: usize) {
    let all: Vec<u32> = (0..calls + lines + ranges).map(|i| p.add(i).read_unaligned()).collect(); let m = &mut (*c).m;
    m.places = esp_soc::machine::Places { core: 1, loop_pc, rest: rest as u64, calls: all[..calls].to_vec(), lines: all[calls..calls + lines].to_vec(), ..Default::default() };
    *SKETCH.lock().unwrap() = all[calls + lines..].to_vec();
    m.on_call = Some(called);
}
/// The place in the sketch that is running, or that called what is running. 0: something else.
/// # Safety
/// `c` comes from `create`
#[no_mangle] pub unsafe extern "C" fn sketch_pc(c: *mut Chip) -> u32 { let m = &mut (*c).m; place(&m.cores[1], &mut m.bus, false) }
/// Stop at the next line
/// # Safety
/// `c` comes from `create`
#[no_mangle] pub unsafe extern "C" fn step_line(c: *mut Chip, on: u32) { (*c).m.places.stepping = on != 0; }
/// # Safety
/// `c` comes from `create`
#[no_mangle] pub unsafe extern "C" fn stepping(c: *const Chip) -> u32 { (*c).m.places.stepping as u32 }
/// # Safety
/// `c` comes from `create`
#[no_mangle] pub unsafe extern "C" fn line(c: *mut Chip) -> u32 { (*c).m.places.line }
/// Another board sent this radio frame
/// # Safety
/// `c` comes from `create`, `p` from `alloc`
#[no_mangle] pub unsafe extern "C" fn air(c: *mut Chip, p: *const u8, len: usize) {
    (*c).m.bus.periph.wifi.hear(std::slice::from_raw_parts(p, len));
}
/// Another board calls this address on the two-wire bus. Which controller listens there: 1 or 2, or 0.
/// # Safety
/// `c` comes from `create`
#[no_mangle] pub unsafe extern "C" fn i2c_listens(c: *mut Chip, address: u32) -> u32 {
    let p = &mut (*c).m.bus.periph; let Some(bus) = p.i2c.iter().position(|x| x.listens(address as u8)) else { return 0 };
    let pins = p.i2c_route(bus); p.i2c[bus].set_pins(pins); bus as u32 + 1
}
/// What that board does: 0 is called to listen, 1 is called to speak, 2 a byte comes, 3 gives a byte, 4 the end
/// # Safety
/// `c` comes from `create`
#[no_mangle] pub unsafe extern "C" fn i2c_hear(c: *mut Chip, bus: u32, what: u32, value: u32) -> u32 {
    let b = &mut (*c).m.bus; b.irq_dirty = true; let x = &mut b.periph.i2c[bus as usize & 1];
    match what { 0 | 1 => x.called(what == 1), 2 => x.hear(value as u8), 3 => return x.say() as u32, _ => x.let_go() }
    0
}
/// Is this the address of the board, with its radio on?
/// # Safety
/// `c` comes from `create`, `p` from `alloc`: 6 bytes
#[no_mangle] pub unsafe extern "C" fn answers(c: *const Chip, p: *const u8) -> u32 { (*c).m.bus.periph.wifi.answers(std::slice::from_raw_parts(p, 6)) as u32 }
/// A finger on a touch pin
/// # Safety
/// `c` comes from `create`
#[no_mangle] pub unsafe extern "C" fn touch(c: *mut Chip, pin: u32, on: u32) { (*c).m.bus.periph.adc.set_touch_input(pin as u8, on != 0); }
/// Runs until this cycle, or until `stop`. 0: it can go on.
/// # Safety
/// `c` comes from `create`
#[no_mangle] pub unsafe extern "C" fn run_until(c: *mut Chip, cycle: f64) -> u32 {
    let r = run(c, cycle);
    for port in 0..2 {
        let i2s = &mut (*c).m.bus.periph.i2s[port].playing; if i2s.heard.is_empty() { continue; }
        let (heard, rate) = (std::mem::take(&mut i2s.heard), i2s.rate); let pins = (*c).m.bus.periph.i2s_pins(port);
        host_sound(pins, rate, heard.as_ptr(), heard.len());
    }
    if (*c).m.bus.ble_enabled() { tell_ble(c); }
    r
}
unsafe fn run(c: *mut Chip, cycle: f64) -> u32 {
    let m: &mut Machine<_> = &mut (*c).m;
    esp_soc::STOP.store(false, std::sync::atomic::Ordering::Relaxed);
    let end = cycle as u64; m.max_cycles = end;
    // Something outside has changed at a pin with a wire: no more resting. Who waits at a serial port hears from the port itself.
    match (*LEVELS.0.get())[PINS] {
        0 => {}
        1 if !SERIAL_WAITS.load(Relaxed) => { m.places.until = 0; WAITS.store(m.bus.cycles(), Relaxed); }
        // the pins are read after a step, so the first one is short
        _ => m.max_cycles = end.min(m.bus.cycles() + 1),
    }
    while m.bus.cycles() < end && !esp_soc::STOP.load(std::sync::atomic::Ordering::Relaxed) {
        match m.run(u64::MAX) {
            Stop::Halted | Stop::MaxInsns => { if m.max_cycles >= end || esp_soc::STOP.load(std::sync::atomic::Ordering::Relaxed) { return 0; } m.max_cycles = end; }
            Stop::SwReset => { DELAYS.lock().unwrap().clear(); m.reboot(); }
            other => { log(&format!("stopped: {other:?}")); return 1; }
        }
    }
    0
}
/// # Safety
/// `c` comes from `create`
#[no_mangle] pub unsafe extern "C" fn cycles(c: *const Chip) -> f64 { (*c).m.bus.cycles() as f64 }
/// # Safety
/// `c` comes from `create`
#[no_mangle] pub unsafe extern "C" fn pc(c: *const Chip, core: usize) -> u32 { let c = &*c; c.m.cores[core].pc }
/// # Safety
/// `c` comes from `create`, `p` from `alloc`
#[no_mangle] pub unsafe extern "C" fn serial_in(c: *mut Chip, port: usize, p: *const u8, len: usize) { (*c).m.bus.uart_input(port, std::slice::from_raw_parts(p, len)); }
