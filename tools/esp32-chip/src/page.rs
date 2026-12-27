use esp_soc::nat::{Connect, FlowId, HostFwdSpec, NatTransport, Resolve};
use std::{io, net::SocketAddrV4};

#[link(wasm_import_module = "env")]
extern "C" {
    /// Connections to the outside. State: 0 busy, 1 open, 2 refused. Read and write: -1 try again later, 0 at the end.
    fn host_tcp_open(ip: u32, port: u32) -> u32;
    fn host_tcp_state(id: u32) -> u32;
    fn host_tcp_read(id: u32, to: *mut u8, len: usize) -> i32;
    fn host_tcp_write(id: u32, from: *const u8, len: usize) -> i32;
    fn host_tcp_end(id: u32);
    fn host_tcp_close(id: u32);
    /// The address of a name, or 0
    fn host_name(name: *const u8, len: usize) -> u32;
    /// Somebody who wants to visit the board: the port in the upper half and the connection in the lower half, or 0.
    /// `own`: over the board's own Wi-Fi.
    fn host_visit(own: u32) -> u32;
    /// The address of the board that made this visit, or 0 for a person
    fn host_from(id: u32) -> u32;
}
/// The internet of the board is the page: it opens web pages and is the message server. `own`: a visitor on the board's own Wi-Fi.
pub struct Page { pub own: bool }
fn again(n: i32) -> io::Result<usize> { if n < 0 { Err(io::ErrorKind::WouldBlock.into()) } else { Ok(n as usize) } }
impl NatTransport for Page {
    fn tcp_connect(&mut self, to: SocketAddrV4) -> Option<FlowId> { Some(unsafe { host_tcp_open(u32::from(*to.ip()), to.port() as u32) }) }
    fn tcp_state(&mut self, id: FlowId) -> Connect { match unsafe { host_tcp_state(id) } { 0 => Connect::Pending, 1 => Connect::Open, _ => Connect::Failed(io::ErrorKind::ConnectionRefused) } }
    fn tcp_read(&mut self, id: FlowId, to: &mut [u8]) -> io::Result<usize> { again(unsafe { host_tcp_read(id, to.as_mut_ptr(), to.len()) }) }
    fn tcp_write(&mut self, id: FlowId, from: &[u8]) -> io::Result<usize> { again(unsafe { host_tcp_write(id, from.as_ptr(), from.len()) }) }
    fn tcp_shutdown(&mut self, id: FlowId) { unsafe { host_tcp_end(id) } }
    fn tcp_close(&mut self, id: FlowId, _: bool) { unsafe { host_tcp_close(id) } }
    fn udp_open(&mut self, _: SocketAddrV4) -> io::Result<FlowId> { Err(io::ErrorKind::Unsupported.into()) }
    fn udp_send(&mut self, _: FlowId, d: &[u8]) -> io::Result<usize> { Ok(d.len()) }
    fn udp_recv(&mut self, _: FlowId, _: &mut [u8]) -> io::Result<usize> { again(-1) }
    fn udp_close(&mut self, _: FlowId) {}
    fn resolver(&self) -> [u8; 4] { [192, 168, 4, 3] }
    fn resolve(&mut self, name: &str, qtype: u16) -> Option<u32> {
        let ip = if qtype == 1 { unsafe { host_name(name.as_ptr(), name.len()) } } else { 1 };
        NAMES.with_borrow_mut(|n| { let id = n.1; n.1 += 1; n.0.push((id, match ip { 0 => Resolve::Failed(3), 1 => Resolve::Addrs(vec![], 60), ip => Resolve::Addrs(vec![ip.to_be_bytes()], 60) })); Some(id) })
    }
    fn resolved(&mut self) -> Option<(u32, Resolve)> { NAMES.with_borrow_mut(|n| n.0.pop()) }
    fn tcp_from(&self, id: FlowId) -> Option<[u8; 4]> { match unsafe { host_from(id) } { 0 => None, ip => Some(ip.to_be_bytes()) } }
    fn tcp_accept(&mut self) -> Option<(FlowId, [u8; 4], u16)> { let v = unsafe { host_visit(self.own as u32) }; (v != 0).then_some((v & 0xffff, if self.own { HostFwdSpec::TO_ACCESS_POINT } else { station() }, (v >> 16) as u16)) }
    fn waits(&self) -> bool { true }
}
/// Which of the boards in the circuit this is: 0, 1. It gives the last number of its address.
pub static NTH: std::sync::atomic::AtomicU8 = std::sync::atomic::AtomicU8::new(0);
pub fn station() -> [u8; 4] { [192, 168, 1, 50 + NTH.load(std::sync::atomic::Ordering::Relaxed)] }
thread_local! { static NAMES: std::cell::RefCell<(Vec<(u32, Resolve)>, u32)> = const { std::cell::RefCell::new((Vec::new(), 1)) }; }
