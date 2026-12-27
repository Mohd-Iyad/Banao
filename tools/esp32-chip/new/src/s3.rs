//! What only the ESP32-S3 has: two Xtensa cores, 49 pins, 240 MHz
use xtensa_lx7::{bus::Bus, Core as _};
pub use esp32s3::{bus::SocBus, Machine};
pub use xtensa_lx7::Cpu;
pub const PINS: usize = 49;
pub const HZ: f64 = 240e6;
/// The size that the Arduino core writes into programs for this board
pub const FLASH: usize = 8 << 20;
pub const PAGE_AT: usize = 0xe000;
/// The core that runs the sketch, and its number
pub const APP: usize = 1;
const APP_CPU: u32 = 0xabab;
pub fn machine(mac: [u8; 6]) -> Machine { let mut m = esp32s3::machine(mac); m.bus.outside = true; m.bus.periph.rtc.analog.host = Some(crate::volts); m }
pub fn is_app(cpu: &Cpu) -> bool { cpu.prid == APP_CPU }
fn first(cpu: &Cpu) -> u8 { (cpu.ps >> 16 & 3) as u8 * 4 + 2 }
/// An argument of the function that begins here
pub fn arg(cpu: &Cpu, i: u8) -> u32 { cpu.get_ar(first(cpu) + i) }
pub fn set_arg(cpu: &mut Cpu, i: u8, v: u32) { let n = first(cpu) + i; cpu.set_ar(n, v) }
/// The answer of a function that has just come back. The compiler only calls with call8.
pub fn answer(cpu: &Cpu) -> u32 { cpu.get_ar(10) }
pub fn set_answer(cpu: &mut Cpu, v: u32) { cpu.set_ar(10, v) }
/// setup() starts. This chip keeps its chain of calls itself.
pub fn begins(_: &Cpu) {}
pub fn stack(cpu: &Cpu) -> u32 { cpu.get_ar(1) }
pub fn count(cpu: &Cpu) -> u64 { cpu.insn_count() }
/// The place in the sketch that led to where the processor is now, or 0. Follows the calls back, through the registers and then through the stack.
pub fn place(cpu: &Cpu, bus: &mut SocBus, entering: bool, inside: impl Fn(u32) -> bool) -> u32 {
    if inside(cpu.pc) { return cpu.pc; }
    let ar = |base: u32, n: u32| cpu.ar[((base * 4 + n) & 63) as usize];
    let mut base = cpu.windowbase; let mut live = true;
    let (mut a0, mut sp) = if entering { (ar(base, (cpu.ps >> 16 & 3) * 4), 0) } else { (ar(base, 0), ar(base, 1)) };
    let mut first = entering;
    for _ in 0..40 {
        if a0 == 0 { return 0; }
        let from = (a0 & 0x3fff_ffff | 0x4000_0000).wrapping_sub(3);
        if inside(from) { return from; }
        if live {
            if !first { base = (base + 16 - (a0 >> 30)) & 15; }
            first = false;
            if cpu.windowstart >> base & 1 == 1 { a0 = ar(base, 0); sp = ar(base, 1); continue; }
            live = false;
        }
        if !(0x3fc8_8000..0x3fd0_0000).contains(&sp) { return 0; }
        let (Ok(next), Ok(up)) = (bus.read32(sp - 16), bus.read32(sp - 12)) else { return 0 };
        a0 = next; sp = up;
    }
    0
}
/// This chip has no such calls
pub fn jump_to(_: &mut SocBus, _: u32, _: &[u32]) -> u32 { 0 }
pub fn wire(m: &Machine, bus: u32) -> Option<(u8, u8)> { m.bus.periph.i2c[bus as usize & 1].pins() }
