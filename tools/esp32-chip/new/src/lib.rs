//! The ESP32-S3 or ESP32-C3 for Banao, like `banao` for the classic ESP32. The feature `s3` or `c3` chooses the chip.
//! Not here: Bluetooth, sound, touch pins, ESP-NOW, and answering on the two-wire bus.
use esp_soc::{nat::Nat, wifi::{sta::StaConfig, ApConfig}, SocBus as _, Stop};
use std::{sync::Mutex, sync::atomic::{AtomicBool, AtomicU64, Ordering::Relaxed}};

#[cfg(feature = "s3")] #[path = "s3.rs"] mod chip;
#[cfg(feature = "c3")] #[path = "c3.rs"] mod chip;
#[path = "../../banao/src/page.rs"] mod page;
#[path = "../../banao/src/wires.rs"] mod wires;
use chip::{answer, arg, is_app, set_answer, set_arg, stack, Cpu, SocBus, HZ, PINS};
#[cfg(feature = "s3")] use xtensa_lx7::{bus::Bus, Core};
#[cfg(feature = "c3")] use riscv_rv32::{bus::Bus, Core};
use page::{station, Page, NTH};
use wires::{Banao, LEVELS, WATCHED};

#[link(wasm_import_module = "env")]
extern "C" {
    fn host_log(ptr: *const u8, len: usize);
    fn host_volts(pin: u32) -> f32;
    /// One of the functions that `places` names begins: its first two arguments, and the place in the sketch that led to it (0: none)
    fn host_call(which: u32, a: u32, b: u32, from: u32);
}
fn log(s: &str) { unsafe { host_log(s.as_ptr(), s.len()) } }
fn volts(pin: u8) -> f32 { unsafe { host_volts(pin as u32) } }

/// Cycles in a microsecond, and half a bit on the SPI wires
const US: f64 = HZ / 1e6;
const SPI_HALF: u64 = (US / 4.0) as u64;
#[cfg(feature = "c3")] fn news() -> bool { unsafe { std::ptr::read_volatile((LEVELS.0.get() as *const u8).add(PINS)) != 0 } }
fn forget() {}
/// The program switched a pin, so it is not waiting
fn works(cycle: u64) { WAITS.store(cycle, Relaxed); SERIAL_WAITS.store(false, Relaxed); }

const PASSWORD: &str = "practice";
/// Addresses that belong to the sketch: begin, end, begin, end...
static SKETCH: Mutex<Vec<u32>> = Mutex::new(Vec::new());
fn in_sketch(pc: u32) -> bool { let s = SKETCH.lock().unwrap(); s.partition_point(|&x| x <= pc) & 1 == 1 }

pub struct Chip { m: chip::Machine }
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
    let mut m = chip::machine([0x24, 0x6f, 0x28, 0, 0x11, 0x22 + 0x11 * nth as u8]);
    m.bus.board = Box::new(Banao::new());
    m.bus.attach_board_devices();
    m.bus.set_flash_size(chip::FLASH);
    m.rt.enabled = false; m.console.mask = 0;
    let wifi = ApConfig { ssid: "Banao-WiFi".into(), psk: Some(PASSWORD.into()), epoch_s: Some(seconds as u64), sta_ip: Some(station()), ..ApConfig::parse("").unwrap() };
    let _ = m.bus.attach_wifi(wifi, None);
    let _ = m.bus.attach_nat(Some(Nat::with_transport(false, Box::new(Page { own: false }))), true);
    for core in &mut m.cores { Core::set_jit(core, jit != 0); }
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
#[no_mangle] pub unsafe extern "C" fn wire(c: *const Chip, bus: u32) -> u32 { chip::wire(&(*c).m, bus).map_or(0xffff, |(sda, scl)| (sda as u32) << 8 | scl as u32) }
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
/// A program in Python takes thousands of instructions for one line, so more may lie between two looks, and a rest may be longer: 100 microseconds
static PYTHON: AtomicBool = AtomicBool::new(false);
const PYTHON_BUSY: u64 = 60_000;
const PYTHON_REST: u64 = 24_000;
const PYTHON_IDLE: u64 = 20_000;
/// The program is the interpreter of Python, or not
#[no_mangle] pub extern "C" fn python(on: u32) { PYTHON.store(on != 0, Relaxed); }
/// Is this still the same waiting?
fn same_wait(now: u64) -> bool {
    let gap = now.saturating_sub(LOOKED.load(Relaxed));
    if gap <= if SERIAL_WAITS.load(Relaxed) { SERIAL_BUSY } else if PYTHON.load(Relaxed) { PYTHON_BUSY } else { BUSY } { return true; }
    if gap <= TICK && now - TICKED.load(Relaxed).min(now) > TICK_EVERY { TICKED.store(now, Relaxed); return true; }
    WAITS.store(now, Relaxed); SERIAL_WAITS.store(false, Relaxed); false
}
fn rest_a_while(places: &mut esp_soc::machine::Places, now: u64, longest: u64, did: u64) {
    let longest = if did > if PYTHON.load(Relaxed) { PYTHON_IDLE } else { IDLE } { 0 } else { longest };
    let began = WAITS.load(Relaxed); if now > began { places.until = places.until.max(now + ((now - began) / SLOWLY).min(longest)); }
    LOOKED.store(places.until.max(now), Relaxed);
}
/// Who waits in delayMicroseconds, by its stack, and until when
static DELAYS: Mutex<Vec<(u32, u64)>> = Mutex::new(Vec::new());
static SAFE: Mutex<Vec<(u32, u32)>> = Mutex::new(Vec::new());
/// Where the sketch jumps to this function, found once for each
static JUMPS: Mutex<Vec<(u32, u32)>> = Mutex::new(Vec::new());
fn jumped(bus: &mut SocBus, to: u32) -> u32 {
    let mut all = JUMPS.lock().unwrap(); if let Some(j) = all.iter().find(|j| j.0 == to) { return j.1; }
    let from = chip::jump_to(bus, to, &SKETCH.lock().unwrap()); all.push((to, from)); from
}
fn called(cpu: &mut Cpu, bus: &mut SocBus, places: &mut esp_soc::machine::Places, which: Option<usize>) -> bool {
    let Some(which) = which else {
        let got = answer(cpu) as i32;
        if cpu.pc == places.mended[4] { if is_app(cpu) { STEPS.store(chip::count(cpu).saturating_sub(SERIAL_DID.load(Relaxed)), Relaxed); LOOKED.store(bus.cycles(), Relaxed); } return false; }
        if places.mended[2..4].contains(&cpu.pc) {
            let now = bus.cycles(); if !is_app(cpu) { return false; }
            SERIAL_WAITS.store(got == 0, Relaxed); STEPS.store(chip::count(cpu), Relaxed);
            if got == 0 { rest_a_while(places, now, SERIAL_REST, SERIAL_DID.load(Relaxed)); } else { WAITS.store(now, Relaxed); LOOKED.store(now, Relaxed); }
            return false;
        }
        if cpu.pc == places.mended[0] { if got < 0 { set_answer(cpu, 0); } } else if got == NET_RECV_FAILED { set_answer(cpu, CLOSED as u32); }
        return false;
    };
    if which == 0 { chip::begins(cpu); }
    let (a, b) = (arg(cpu, 0), arg(cpu, 1));
    if which < TOLD { let from = match chip::place(cpu, bus, true, in_sketch) { 0 if is_app(cpu) => jumped(bus, cpu.pc), from => from }; unsafe { host_call(which as u32, a, b, from) }; return false; }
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
                for (i, v) in [socket, SPARE, SPARE_SIZE, LOOK].into_iter().enumerate() { set_arg(cpu, i as u8, v); }
            } else { if which == 11 { places.mended[1] = Core::return_address(cpu, bus); } set_arg(cpu, 0, to); }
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
        17 if a >= 20 && is_app(cpu) => {
            let (now, task) = (bus.cycles(), stack(cpu)); let mut all = DELAYS.lock().unwrap();
            let end = match all.iter().find(|d| d.0 == task) { Some(d) => d.1, None => { if all.len() > 31 { all.remove(0); } let end = now + a as u64 * US as u64; all.push((task, end)); end } };
            if now < end { places.until = end; } else { all.retain(|d| d.0 != task); drop(all); Core::return_from_stub(cpu, bus, 0); }
            true
        }
        // millis, micros or digitalRead again and again: the program waits. The longer it has waited, the longer it rests before it looks again.
        18..=20 if is_app(cpu) => {
            let now = bus.cycles(); let steps = chip::count(cpu); let did = steps.saturating_sub(STEPS.swap(if which == 20 { steps } else { steps + CLOCK }, Relaxed));
            if same_wait(now) { rest_a_while(places, now, match which { 18 => SHORTEST_REST, _ if PYTHON.load(Relaxed) => PYTHON_REST, 19 => LONGEST_REST, _ => SHORTEST_REST }, did); } else { LOOKED.store(now, Relaxed); }
            false
        }
        // The key of a Wi-Fi password takes 4,096 rounds of arithmetic: a second and more on a slow computer. Here it is made in one go.
        21 => {
            let (salt_len, rounds, to, len) = (arg(cpu, 2).min(64), arg(cpu, 3), arg(cpu, 4), arg(cpu, 5));
            if rounds > 10_000 || len > 64 { return false }
            let password: Vec<u8> = (0..64).map_while(|i| bus.read8(a + i).ok().filter(|&c| c != 0)).collect();
            let salt: Vec<u8> = (0..salt_len).map_while(|i| bus.read8(b + i).ok()).collect();
            for (i, v) in esp_periph::crypto::pbkdf2_sha1(&password, &salt, rounds, len as usize).into_iter().enumerate() { let _ = bus.write8(to + i as u32, v); }
            Core::return_from_stub(cpu, bus, 0); true
        }
        SERIAL.. => {
            if is_app(cpu) { let now = bus.cycles(); same_wait(now); SERIAL_DID.store(chip::count(cpu).saturating_sub(STEPS.load(Relaxed)), Relaxed); LOOKED.store(now, Relaxed); places.mended[2 + (which - SERIAL).min(2)] = Core::return_address(cpu, bus); }
            false
        }
        _ => false,
    }
}
/// Where the program has its loop and functions to tell about, where its lines begin, and what belongs to the sketch
/// # Safety
/// `c` comes from `create`, `p` from `alloc`: numbers of 4 bytes
#[no_mangle] pub unsafe extern "C" fn places(c: *mut Chip, loop_pc: u32, rest: u32, p: *const u32, calls: usize, lines: usize, ranges: usize) {
    let all: Vec<u32> = (0..calls + lines + ranges).map(|i| p.add(i).read_unaligned()).collect(); let m = &mut (*c).m;
    m.places = esp_soc::machine::Places { core: chip::APP, loop_pc, rest: rest as u64, calls: all[..calls].to_vec(), lines: all[calls..calls + lines].to_vec(), ..Default::default() };
    *SKETCH.lock().unwrap() = all[calls + lines..].to_vec();
    JUMPS.lock().unwrap().clear();
    m.on_call = Some(called);
}
/// The place in the sketch that is running, or that called what is running. 0: something else.
/// # Safety
/// `c` comes from `create`
#[no_mangle] pub unsafe extern "C" fn sketch_pc(c: *mut Chip) -> u32 { let m = &mut (*c).m; chip::place(&m.cores[chip::APP], &mut m.bus, false, in_sketch) }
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
/// Runs until this cycle, or until `stop`. 0: it can go on.
/// # Safety
/// `c` comes from `create`
#[no_mangle] pub unsafe extern "C" fn run_until(c: *mut Chip, cycle: f64) -> u32 { run(c, cycle) }
unsafe fn run(c: *mut Chip, cycle: f64) -> u32 {
    let m = &mut (*c).m;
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
