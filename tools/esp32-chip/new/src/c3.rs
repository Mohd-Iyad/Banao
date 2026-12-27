//! What only the ESP32-C3 has: one RISC-V core, 22 pins, 160 MHz
use riscv_rv32::{bus::Bus, Core as _};
use std::sync::atomic::{AtomicU32, Ordering::Relaxed};
pub use esp32c3::{bus::SocBus, Machine};
pub use riscv_rv32::Cpu;
pub const PINS: usize = 22;
pub const HZ: f64 = 160e6;
pub const FLASH: usize = 4 << 20;
pub const APP: usize = 0;
pub fn machine(mac: [u8; 6]) -> Machine { let mut m = esp32c3::machine(mac, 4 << 20); m.bus.outside = true; m.bus.news = crate::news; m.bus.periph.adc.analog.host = Some(crate::volts); m }
pub fn is_app(_: &Cpu) -> bool { true }
/// An argument of the function that begins here: a0 to a7
pub fn arg(cpu: &Cpu, i: u8) -> u32 { cpu.x[10 + i as usize] }
pub fn set_arg(cpu: &mut Cpu, i: u8, v: u32) { cpu.x[10 + i as usize] = v }
/// The answer of a function that has just come back
pub fn answer(cpu: &Cpu) -> u32 { cpu.x[10] }
pub fn set_answer(cpu: &mut Cpu, v: u32) { cpu.x[10] = v }
pub fn stack(cpu: &Cpu) -> u32 { cpu.x[2] }
pub fn count(cpu: &Cpu) -> u64 { cpu.insn_count() }
/// Where the stack of the sketch begins: seen when setup() starts
static TOP: AtomicU32 = AtomicU32::new(0);
pub fn begins(cpu: &Cpu) { TOP.store(cpu.x[2], Relaxed) }
/// The Arduino core gives the sketch this many bytes
const STACK: u32 = 8192;
/// The place in the sketch that led to where the processor is now, or 0. This compiler keeps no chain of calls. But the address to go back to
/// always lies in the last word below the frame of the caller, and frames are 16 bytes or a multiple of it: the first one there that is in the sketch counts.
pub fn place(cpu: &Cpu, bus: &mut SocBus, _: bool, inside: impl Fn(u32) -> bool) -> u32 {
    if inside(cpu.pc) { return cpu.pc; }
    let (sp, top) = (cpu.x[2], TOP.load(Relaxed));
    if inside(cpu.x[1].wrapping_sub(2)) { return cpu.x[1].wrapping_sub(2); }
    if sp >= top || top - sp > STACK { return 0; }
    for at in ((sp & !15) + 12..top).step_by(16) {
        let Ok(v) = bus.read32(at) else { return 0 };
        if v & 1 == 0 && inside(v.wrapping_sub(2)) { return v.wrapping_sub(2); }
    }
    0
}
/// A function that calls another one as its very last act only jumps there, and leaves no address to come back to. So this looks for that jump
/// in the parts of the sketch: `j`, or `auipc t1` with `jr t1`, and their short form. 0: nobody jumps there.
pub fn jump_to(bus: &mut SocBus, target: u32, sketch: &[u32]) -> u32 {
    for part in sketch.chunks_exact(2) {
        let mut at = part[0];
        while at < part[1] {
            let Ok(low) = bus.read16(at) else { break }; let low = low as u32;
            if low & 3 != 3 {
                if low & 0xe003 == 0xa001 {
                    let bit = |from: u32, to: u32| (low >> from & 1) << to;
                    let by = bit(3, 1) | bit(4, 2) | bit(5, 3) | bit(11, 4) | bit(2, 5) | bit(7, 6) | bit(6, 7) | bit(9, 8) | bit(10, 9) | bit(8, 10) | bit(12, 11);
                    if at.wrapping_add(((by << 20) as i32 >> 20) as u32) == target { return at; }
                }
                at += 2; continue;
            }
            let word = low | (bus.read16(at + 2).unwrap_or(0) as u32) << 16;
            if word & 0xfff == 0x6f {
                let by = (word >> 21 & 0x3ff) << 1 | (word >> 20 & 1) << 11 | (word >> 12 & 0xff) << 12 | (word >> 31) << 20;
                if at.wrapping_add(((by << 11) as i32 >> 11) as u32) == target { return at; }
            }
            if word & 0xfff == 0x317 {
                let next = bus.read32(at + 4).unwrap_or(0);
                if next & 0xfffff == 0x30067 && at.wrapping_add(word & 0xffff_f000).wrapping_add((next as i32 >> 20) as u32) == target { return at; }
            }
            at += 4;
        }
    }
    0
}
pub fn wire(m: &Machine, _: u32) -> Option<(u8, u8)> { m.bus.periph.i2c.pins() }
