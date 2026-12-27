//! The circuit around a simulated chip: every change of a pin goes out at its exact cycle, and levels, voltages and the parts on the
//! I2C bus come in. Shared by all the chips; `crate` says how many pins there are and how fast the clock is.
use crate::{HZ, PINS, SPI_HALF, US};
use esp_periph::i2c::I2cDevice;
use esp_soc::{board::{BoardEdge, SpiPins}, uart::{UartInput, UartRoute}, BoardModel};
use std::{cell::UnsafeCell, collections::VecDeque, sync::atomic::{AtomicU64, Ordering::Relaxed}};

#[link(wasm_import_module = "env")]
extern "C" {
    /// drive: 0 low, 1 high, 2 nothing, 3 pull-up, 4 pull-down, from 4096 a voltage in millivolts
    fn host_pin(pin: u32, drive: u32, cycle: f64);
    /// A byte for the USB cable
    fn host_serial(byte: u32, cycle: f64);
    fn host_i2c_open(bus: u32, address: u32, read: u32) -> u32;
    fn host_i2c_write(byte: u32) -> u32;
    fn host_i2c_read() -> u32;
    fn host_i2c_stop();
    /// The chip starts again
    fn host_reset();
    /// A radio frame for another board (ESP-NOW). 1: a board with that address heard it.
    fn host_air(ptr: *const u8, len: usize, cycle: f64) -> u32;
}

/// Written by the page at any time, also from inside a callback: 0 low, 1 high, 2 nobody drives it. The last one says that there is something new.
pub struct Levels(pub UnsafeCell<[u8; PINS + 1]>);
unsafe impl Sync for Levels {}
pub static LEVELS: Levels = Levels(UnsafeCell::new([2; PINS + 1]));

/// Pins where somebody looks at the bits of the serial ports
pub static WATCHED: AtomicU64 = AtomicU64::new(0);

#[derive(Clone, Copy)]
struct Wave { hz: f64, duty: u32, period: f64, high: f64, begin: f64, edge: u64, up: bool }
/// A byte that comes in bit by bit: the pin, the length of a bit, when to look next, how many bits, and what they were
#[derive(Clone, Copy, Default)]
struct Hear { pin: Option<u8>, baud: u32, bit: f64, next: f64, count: u32, byte: u32 }
pub struct Banao {
    now: u64, drive: [u16; PINS], seen: [u8; PINS], wave: [Option<Wave>; PINS], waves: u64, edges: Vec<BoardEdge>, free: Vec<u8>,
    hear: [Hear; 3], heard: Vec<UartInput>, senders: u64,
    /// Bits of the serial ports that still have to go out: when, on which pins, and the level
    say: VecDeque<(u64, u64, bool)>, said: [u64; 3],
    /// SPI: the clock's resting level, bits are read at the second edge, the lowest bit goes first (out, in)
    spi: (bool, bool, (bool, bool)),
}
impl Banao {
    pub fn new() -> Self { Self { now: 0, drive: [2; PINS], seen: [2; PINS], wave: [None; PINS], waves: 0, edges: Vec::new(), free: Vec::new(), hear: Default::default(), heard: Vec::new(), senders: 0, say: VecDeque::new(), said: [0; 3], spi: Default::default() } }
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
        crate::forget();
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
                    if self.drive[pin] != drive { crate::works(cycle); }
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
pub struct Wires(u32);
impl I2cDevice for Wires {
    fn start_address(&mut self, _: u8, address: u8, read: bool) -> bool { unsafe { host_i2c_open(self.0, address as u32, read as u32) != 0 } }
    fn write(&mut self, b: u8) -> bool { unsafe { host_i2c_write(b as u32) != 0 } }
    fn read(&mut self) -> u8 { unsafe { host_i2c_read() as u8 } }
    fn stop(&mut self) { unsafe { host_i2c_stop() } }
}
