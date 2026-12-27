// Reads three things from the linked program: its bytes (HEX), how much memory it uses, and which line each address came from.
import type { ChipMap, LineMap, Program } from './types.ts'

/** Program bytes from Intel HEX text */
export function readHex(hex: string): Uint8Array {
  const parts: [number, Uint8Array][] = []; let base = 0, end = 0
  for (const row of hex.split(/\r?\n/)) {
    if (row[0] !== ':') continue
    const b = Uint8Array.from({ length: (row.length - 1) >> 1 }, (_, i) => parseInt(row.slice(1 + i * 2, 3 + i * 2), 16)), n = b[0], type = b[3]
    if (type === 0) { const at = base + (b[1] << 8 | b[2]); parts.push([at, b.subarray(4, 4 + n)]); end = Math.max(end, at + n) }
    else if (type === 2) base = (b[4] << 8 | b[5]) << 4
    else if (type === 4) base = (b[4] << 8 | b[5]) * 65536
  }
  const bytes = new Uint8Array(end).fill(0xff); for (const [at, data] of parts) bytes.set(data, at)
  return bytes
}

const text = (b: Uint8Array, at: number) => { let e = at; while (b[e]) e++; return new TextDecoder().decode(b.subarray(at, e)) }
interface Section { address: number; size: number; data: Uint8Array }
export function readSections(elf: Uint8Array): Map<string, Section> {
  const v = new DataView(elf.buffer, elf.byteOffset, elf.byteLength), out = new Map<string, Section>()
  const table = v.getUint32(32, true), each = v.getUint16(46, true), count = v.getUint16(48, true), at = (i: number) => table + i * each
  const names = elf.subarray(v.getUint32(at(v.getUint16(50, true)) + 16, true))
  for (let i = 1; i < count; i++) {
    const h = at(i), size = v.getUint32(h + 20, true), from = v.getUint32(h + 16, true), empty = v.getUint32(h + 4, true) === 8
    out.set(text(names, v.getUint32(h, true)), { address: v.getUint32(h + 12, true), size, data: empty ? new Uint8Array() : elf.subarray(from, from + size) })
  }
  return out
}
/** Bytes of RAM taken before the program starts */
export const ramUsed = (s: Map<string, Section>) => ['.data', '.bss', '.noinit'].reduce((n, k) => n + (s.get(k)?.size ?? 0), 0)

/** Where the variables end, and where the address stands of the end of what the program asks for while it runs. For telling when memory is full. */
export function memoryOf(elf: Uint8Array, s: Map<string, Section>): Program['memory'] {
  const end = Math.max(0, ...['.data', '.bss', '.noinit'].map(k => s.get(k)).filter(x => x?.size).map(x => (x!.address & 0xffff) + x!.size)), t = s.get('.symtab')?.data, names = s.get('.strtab')?.data; let heap = 0
  if (t && names) { const v = new DataView(t.buffer, t.byteOffset, t.byteLength); for (let p = 0; p + 16 <= t.length; p += 16) if (text(names, v.getUint32(p, true)) === '__brkval') { heap = v.getUint32(p + 4, true) & 0xffff; break } }
  return { end, heap }
}

interface Row { address: number; file: string; line: number }
/** Runs of rows from .debug_line (DWARF 2 to 4), each ended by the first address after it. Also the file names of each unit, by where it starts. */
function readRuns(d: Uint8Array): { runs: { rows: Row[]; end: number }[]; units: Map<number, string[]> } {
  const v = new DataView(d.buffer, d.byteOffset, d.byteLength), runs: { rows: Row[]; end: number }[] = [], units = new Map<number, string[]>(); let p = 0
  const uleb = () => { let r = 0, s = 0, b; do { b = d[p++]; r |= (b & 127) << s; s += 7 } while (b & 128); return r }
  const sleb = () => { let r = 0, s = 0, b; do { b = d[p++]; r |= (b & 127) << s; s += 7 } while (b & 128); return s < 32 && b & 64 ? r | -1 << s : r }
  const str = () => { const s = text(d, p); while (d[p++]); return s }
  while (p + 4 < d.length) {
    const start = p, unitEnd = p + 4 + v.getUint32(p, true), version = v.getUint16(p + 4, true), code = p + 10 + v.getUint32(p + 6, true)
    p += 10; const step = d[p++]; if (version >= 4) p++
    p++; const lineBase = v.getInt8(p++), lineRange = d[p++], opBase = d[p++], lengths = [0, ...d.subarray(p, p + opBase - 1)]; p += opBase - 1
    while (d[p]) str()
    p++; const files = ['']; while (d[p]) { files.push(str()); uleb(); uleb(); uleb() }
    units.set(start, files); p = code
    let address = 0, file = 1, line = 1, rows: Row[] = []
    const row = () => rows.push({ address, file: files[file] ?? '', line })
    while (p < unitEnd) {
      const op = d[p++]
      if (op >= opBase) { const n = op - opBase; address += Math.floor(n / lineRange) * step; line += lineBase + n % lineRange; row() }
      else if (op === 0) {
        const size = uleb(), next = p + size, sub = d[p++]
        if (sub === 1) { runs.push({ rows, end: address }); rows = []; address = 0; file = 1; line = 1 }
        else if (sub === 2) address = size === 5 ? v.getUint32(p, true) : v.getUint16(p, true)
        else if (sub === 3) files.push(str())
        p = next
      } else if (op === 1) row()
      else if (op === 2) address += uleb() * step
      else if (op === 3) line += sleb()
      else if (op === 4) file = uleb()
      else if (op === 8) address += Math.floor((255 - opBase) / lineRange) * step
      else if (op === 9) { address += v.getUint16(p, true); p += 2 }
      else for (let i = 0; i < lengths[op]; i++) uleb()
    }
    p = unitEnd
  }
  return { runs, units }
}

interface Call { from: number; to: number; file: string; line: number }
/** Places where gcc copied one part into another, with the line that asked for it (.debug_info, DWARF 2 to 4), outer ones first */
function readCalls(s: Map<string, Section>, units: Map<number, string[]>): Call[] {
  const d = s.get('.debug_info')?.data, ab = s.get('.debug_abbrev')?.data, ranges = s.get('.debug_ranges')?.data, calls: Call[] = []; if (!d || !ab) return calls
  const v = new DataView(d.buffer, d.byteOffset, d.byteLength), rv = ranges && new DataView(ranges.buffer, ranges.byteOffset, ranges.byteLength)
  const uleb = (b: Uint8Array, c: { p: number }) => { let r = 0, k = 0, x; do { x = b[c.p++]; r += (x & 127) * 2 ** k; k += 7 } while (x & 128); return r }
  for (let unit = 0; unit + 11 < d.length;) {
    const end = unit + 4 + v.getUint32(unit, true), version = v.getUint16(unit + 4, true), size = d[unit + 10], c = { p: unit + 11 }
    const kinds = new Map<number, [number, [number, number][]]>(), a = { p: v.getUint32(unit + 6, true) }
    for (let code; code = uleb(ab, a);) { const tag = uleb(ab, a), list: [number, number][] = []; a.p++; for (;;) { const n = uleb(ab, a), f = uleb(ab, a); if (!n && !f) break; list.push([n, f]) } kinds.set(code, [tag, list]) }
    const word = (n: number) => { const x = n === 1 ? d[c.p] : n === 2 ? v.getUint16(c.p, true) : v.getUint32(c.p, true); c.p += n; return x }
    const value = (form: number): number => {
      if (form === 0x01) return word(size)
      if (form === 0x0b || form === 0x0c || form === 0x11) return word(1)
      if (form === 0x05 || form === 0x12) return word(2)
      if (form === 0x06 || form === 0x13 || form === 0x0e || form === 0x17) return word(4)
      if (form === 0x10) return word(version === 2 ? size : 4)
      if (form === 0x07 || form === 0x14 || form === 0x20) { c.p += 8; return 0 }
      if (form === 0x0d || form === 0x0f || form === 0x15) return uleb(d, c)
      if (form === 0x08) { while (d[c.p++]); return 0 }
      if (form === 0x19) return 1
      if (form === 0x16) return value(uleb(d, c))
      const n = form === 0x0a ? word(1) : form === 0x03 ? word(2) : form === 0x04 ? word(4) : form === 0x09 || form === 0x18 ? uleb(d, c) : NaN
      if (Number.isNaN(n)) throw new Error(`debug form ${form}`)
      c.p += n; return 0
    }
    let base = 0, files: string[] = []
    while (c.p < end) {
      const kind = kinds.get(uleb(d, c)); if (!kind) continue
      const at: Record<number, number> = {}; let length = false
      for (const [name, form] of kind[1]) { at[name] = value(form); if (name === 0x12) length = form !== 0x01 }
      if (kind[0] === 0x11) { base = at[0x11] ?? 0; files = units.get(at[0x10]) ?? [] }
      if (kind[0] !== 0x1d) continue
      const add = (from: number, to: number) => { if (from > 0 && to > from) calls.push({ from, to, file: files[at[0x58]] ?? '', line: at[0x59] }) }
      if (at[0x55] !== undefined && rv) for (let p = at[0x55], b = base; ; p += size * 2) { const get = (o: number) => size === 2 ? rv.getUint16(o, true) : rv.getUint32(o, true), x = get(p), y = get(p + size); if (!x && !y) break; if (x === 2 ** (8 * size) - 1) b = y; else add(b + x, b + y) }
      else if (at[0x11] !== undefined) add(at[0x11], length ? at[0x11] + at[0x12] : at[0x12])
    }
    unit = end
  }
  return calls
}

/** Which student line runs at each address. Board code used inside a student line counts as that line. */
export function lineMap(sections: Map<string, Section>, lineCount: number): LineMap {
  const data = sections.get('.debug_line')?.data; if (!data) return [[0, 0]]
  const isSketch = (f: string) => f.endsWith('sketch.ino'), marks: LineMap = [[0, 0]]
  // Parts the linker threw away are left at address 0, where only the start-up table really is
  const { runs: all, units } = readRuns(data), calls = readCalls(sections, units).filter(c => isSketch(c.file))
  const runs = all.filter(r => r.rows.length && r.rows[0].address > 0 && r.end > r.rows[0].address && r.rows.some(x => isSketch(x.file))).sort((a, b) => a.rows[0].address - b.rows[0].address)
  for (const run of runs) {
    let line = 0
    for (const r of run.rows) { line = isSketch(r.file) ? r.line : calls.findLast(c => c.from <= r.address && r.address < c.to)?.line ?? line; if (line > lineCount) line = 0; if (r.address < run.end) marks.push([r.address, line]) }
    marks.push([run.end, 0])
  }
  // One entry per address (the last one counts), and none that repeats the line before it
  return marks.filter((m, i) => m[0] !== marks[i + 1]?.[0]).filter((m, i, a) => !i || m[1] !== a[i - 1][1])
}
/** The line running at a byte address */
export function lineAt(map: LineMap, address: number) { let lo = 0, hi = map.length - 1, line = 0; while (lo <= hi) { const m = (lo + hi) >> 1; if (map[m][0] <= address) { line = map[m][1]; lo = m + 1 } else hi = m - 1 } return line }

/** Functions of the ESP32 that Banao hears about when a program calls them. The ones after the first six let a safe page (https) work without
 * keys, and any password fit the practice Wi-Fi. The next four save time while a program waits, then one makes the key of a Wi-Fi password at once, and the rest is Bluetooth serial: tools/esp32-chip/src/lib.rs, which counts on this order. */
export const CALLS = ['_Z5setupv', 'delay', '__pinMode', '__analogRead', 'esp_wifi_start', 'heap_caps_alloc_failed', 'mbedtls_ssl_set_bio', 'mbedtls_ssl_handshake', 'mbedtls_ssl_get_verify_result',
  'mbedtls_ssl_close_notify', 'mbedtls_ssl_write', 'mbedtls_ssl_read', 'mbedtls_ssl_get_bytes_avail', 'mbedtls_net_send', 'mbedtls_net_recv', 'lwip_recv', 'esp_wifi_set_config', 'delayMicroseconds', 'micros', 'millis', '__digitalRead', 'pbkdf2_sha1',
  ...['5beginE6Stringbb', '9availableEv', '4readEv', '4peekEv', '5writeEh', '5writeEPKhj', '9hasClientEv', '9connectedEi', '3endEv', '10disconnectEv', '7isReadyEbi', '8isClosedEv', '6setPinEPKch', '7connectE6String'].map(n => `_ZN15BluetoothSerial${n}`)]
/** More of them, for a program that waits at a serial port. Apart, because the chip of 1.5.3 took everything after CALLS for Bluetooth. They come right after CALLS. */
const WAITS = ['uartAvailable', 'uartReadBytes', 'yield']
/** Bluetooth LE: where the program hands over to the radio, for the simulated one. The order is that of `bluetooth` in tools/esp32-chip/src/lib.rs. */
const BLE = ['esp_bt_controller_init', 'xTaskCreatePinnedToCore', 'vTaskDelay', '_bt_controller_bss_start', '_bt_controller_bss_end', 'esp_bt_controller_enable', 'esp_vhci_host_register_callback', 'esp_vhci_host_check_send_available', 'esp_vhci_host_send_packet', 'esp_bt_controller_get_status',
  'esp_bt_controller_rom_mem_release', 'esp_bt_controller_disable', 'esp_bt_controller_deinit', 'esp_bt_controller_mem_release', 'esp_bt_mem_release', 'esp_ble_tx_power_get', 'esp_ble_tx_power_set']
/** The same for the ESP8266, in the order of tools/esp8266-chip/banao.c: waiting, pins, the two-wire bus and measuring; searching for networks; a safe page without
 * keys; asking for memory. The rest is where the program hands over to its Wi-Fi: the order of `names` in the emulator's net.c.
 * New names go to the end, so that programs made before still fit. */
export const CALLS_8266 = ['setup', 'delay', '__pinMode', '__analogRead', 'twi_init', 'twi_writeTo', 'twi_readFrom', 'system_adc_read', 'system_adc_read_fast', 'delayMicroseconds', 'micros', 'millis', '__digitalRead', 'loop', 'wifi_station_scan',
  'br_ssl_engine_set_buffers_bidi', 'br_ssl_client_reset', 'br_ssl_engine_current_state', 'br_ssl_engine_flush', 'br_ssl_engine_sendapp_buf', 'br_ssl_engine_sendapp_ack', 'br_ssl_engine_sendrec_buf', 'br_ssl_engine_sendrec_ack',
  'br_ssl_engine_recvrec_buf', 'br_ssl_engine_recvrec_ack', 'br_ssl_engine_recvapp_buf', 'br_ssl_engine_recvapp_ack', 'malloc', 'realloc', 'system_deep_sleep', 'system_deep_sleep_instant', 'system_deep_sleep_local_2',
  'glue2esp_linkoutput', 'esp2glue_alloc_for_recv', 'esp2glue_ethernet_input', 'esp2glue_pbuf_freed', 'esp2glue_netif_update', 'esp2glue_netif_set_up1down0', 'esp2glue_dhcp_start', 'esp2glue_dhcp_stop', 'glue2esp_ifupdown', 'esp2glue_lwip_init',
  'wifi_station_connect', 'wifi_station_disconnect', 'wifi_station_get_connect_status', 'wifi_get_ip_info', 'wifi_set_ip_info', 'wifi_set_event_handler_cb', 'wifi_station_dhcpc_start', 'wifi_station_dhcpc_stop', 'wifi_station_dhcpc_status',
  'wifi_station_get_rssi', 'wifi_get_macaddr', 'wifi_station_get_config', 'wifi_station_set_config', 'wifi_station_set_config_current', 'wifi_get_channel', 'wifi_set_opmode', 'wifi_set_opmode_current', 'wifi_get_opmode',
  'esp_now_init', 'esp_now_deinit', 'esp_now_register_send_cb', 'esp_now_unregister_send_cb', 'esp_now_register_recv_cb', 'esp_now_unregister_recv_cb', 'esp_now_send', 'esp_now_add_peer', 'esp_now_del_peer',
  'twi_setAddress', 'twi_attachSlaveRxEvent', 'twi_attachSlaveTxEvent', 'twi_enableSlaveMode', 'twi_transmit']
/** For the simulated ESP32 or ESP8266: the lines, and where some functions begin. 0: the program does not have it. */
export function chipMap(elf: Uint8Array, lineCount: number, names = CALLS): ChipMap {
  const s = readSections(elf), t = s.get('.symtab')!.data, all = s.get('.strtab')!.data, v = new DataView(t.buffer, t.byteOffset, t.byteLength), at = new Map<string, number>(), ble = new Map<string, number>(); let first = 0
  for (let p = 0; p + 16 <= t.length; p += 16) {
    const name = text(all, v.getUint32(p, true)), to = v.getUint32(p + 4, true); if ((t[p + 12] & 15) === 2) at.set(name, to)
    if (names === CALLS && BLE.includes(name)) { ble.set(name, to); if (name === BLE[0]) first = v.getUint32(p + 8, true) }
  }
  return { loop: at.get('_Z4loopv') ?? 0, calls: names.map(n => at.get(n) ?? 0), lines: lineMap(s, lineCount), ...(names === CALLS && { waits: WAITS.map(n => at.get(n) ?? 0) }), ...(first && { ble: [...BLE.map(n => ble.get(n) ?? 0), first] }) }
}
