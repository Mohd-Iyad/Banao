//! The practice Wi-Fi for the simulated ESP8266, which hands over whole packets: addresses, names, and connections to the page
#[path = "../../banao/src/page.rs"]
mod page;
use esp_soc::{nat::Nat, net::VirtualNet};
use page::{station, Page, NTH};

#[link(wasm_import_module = "env")]
extern "C" { fn host_packet_in(at: *const u8, len: usize, own: u32); }
fn give(all: Vec<Vec<u8>>, own: bool) { for p in all { unsafe { host_packet_in(p.as_ptr(), p.len(), own as u32) } } }

/// Two networks: the practice Wi-Fi, and the one that the board makes itself. On that one there is a phone, which visits the board.
pub struct Air { net: VirtualNet, own: Nat }
const PHONE: [u8; 4] = [192, 168, 4, 2];
const PHONE_MAC: [u8; 6] = [0x02, 0x53, 0x54, 0x41, 0x00, 0x01];
const ARP: [u8; 10] = [8, 6, 0, 1, 8, 0, 6, 4, 0, 1];

#[no_mangle] pub extern "C" fn alloc(len: usize) -> *mut u8 { let mut v = vec![0u8; len.max(1)]; let p = v.as_mut_ptr(); std::mem::forget(v); p }
/// # Safety
/// `p` comes from `alloc` with the same length
#[no_mangle] pub unsafe extern "C" fn release(p: *mut u8, len: usize) { drop(Vec::from_raw_parts(p, len.max(1), len.max(1))); }
#[no_mangle] pub extern "C" fn create(seconds: f64, nth: u32) -> *mut Air {
    NTH.store(nth as u8, std::sync::atomic::Ordering::Relaxed);
    let mut net = VirtualNet::new(false); net.set_station_ip(station()); net.epoch_us = Some((seconds * 1e6) as u64); net.local_ntp = true;
    net.set_nat(Some(Nat::with_transport(false, Box::new(Page { own: false }))));
    Box::into_raw(Box::new(Air { net, own: Nat::with_transport(false, Box::new(Page { own: true })) }))
}
/// A packet from the board. An empty one on its own network: that network has ended.
/// # Safety
/// `a` comes from `create`, `p` from `alloc`
#[no_mangle] pub unsafe extern "C" fn packet(a: *mut Air, p: *const u8, len: usize, us: f64, own: u32) {
    let Air { net, own: nat } = &mut *a;
    if own == 0 { return give(net.handle(std::slice::from_raw_parts(p, len), us as u64), false); }
    if len < 14 { nat.abort_all(); return nat.clear_peer(); }
    let f = std::slice::from_raw_parts(p, len); let mac: [u8; 6] = f[6..12].try_into().unwrap();
    if len >= 42 && f[12..22] == ARP {
        // the board tells or asks who is where
        nat.set_peer(PHONE, PHONE_MAC, mac, f[28..32].try_into().unwrap());
        if f[38..42] == PHONE { give(vec![[&mac[..], &PHONE_MAC, &ARP[..9], &[2], &PHONE_MAC, &PHONE, &f[22..32]].concat()], true); }
    } else { give(nat.from_guest(f, us as u64), true); }
}
/// # Safety
/// `a` comes from `create`
#[no_mangle] pub unsafe extern "C" fn poll(a: *mut Air, us: f64) { give((*a).net.poll(us as u64), false); give((*a).own.poll(us as u64), true); }
/// The board starts again
/// # Safety
/// `a` comes from `create`
#[no_mangle] pub unsafe extern "C" fn reset(a: *mut Air) { let Air { net, own } = &mut *a; if let Some(x) = &mut net.nat { x.abort_all() } own.abort_all(); own.clear_peer(); }
