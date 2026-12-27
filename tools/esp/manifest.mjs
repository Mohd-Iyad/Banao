// The description of a board for Banao: only useful libraries, and the extra ones
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { LCD } from '../../src/compiler/headers/lcd.ts'
import { moreHeaders } from '../../src/compiler/headers/more.ts'
import { HERE, json, plain } from './common.mjs'
/** Written for Banao: the makers of these two do not say, or do not allow, that others pass on a changed copy */
const OWN = { LiquidCrystal_I2C: [LCD, 'Wire'], NewPing: [moreHeaders('NewPing.h')['NewPing.h']] }
/** The files of the one that arduino-wasm brings */
export const NOT_OURS = p => p.startsWith('/opt/pio-libs/all/LiquidCrystal_I2C/')
const NO_LIBRARIES = ['LiquidCrystal_I2C', 'Matter', 'OpenThread', 'ESP RainMaker', 'ESP Insights', 'ESP_SR', 'USB', 'WiFiProv', 'ESP_HostedOTA', 'PPP', 'Ethernet', 'ESP8266AVRISP', 'ESP8266WiFiMesh', 'GDBStub', 'NetDump', 'lwIP_enc28j60', 'lwIP_w5100', 'lwIP_w5500', 'lwIP_Ethernet', 'lwIP_PPP', 'TFT_Touch_Shield_V2', 'SPISlave', 'FSTools']
export const NO_FILES = /esp_matter|connectedhomeip|openthread|zboss|zigbee|tflite|rainmaker|insights|ble_mesh|libmesh|libsodium|esp32-camera|esp-modbus|esp_modem|esp-dsp|esp-sr|network_provisioning|rmaker|chmorgan|\/parallel\/|\/pstl\//
export function manifest(board) {
  const m = json(`boards/${board}.json`), over = new Map(), size = d => Buffer.byteLength(d)
  const add = (data, ext) => { const bytes = Buffer.from(data), sha256 = createHash('sha256').update(bytes).digest('hex'), file = `files/${sha256.slice(0, 32)}.${ext}`; over.set(file, bytes); return { file, size: size(bytes), sha256 } }
  delete m.rebuild; delete m.pch; delete m.tools.cc1 // Banao code is always C++
  const index = json(m.headerIndex.file); index.files = index.files.filter(([d, p]) => !NO_FILES.test(`${index.dirs[d]}/${p}`) && !NOT_OURS(`${index.dirs[d]}/${p}`))
  const dir = join(HERE, 'libs', board), extra = readdirSync(dir).filter(f => f.endsWith('.json')).map(f => JSON.parse(readFileSync(join(dir, f))))
  // A newer one takes the place of the one that arduino-wasm brings
  const old = m.libraries.filter(l => extra.some(x => x.entry.name === l.name)), gone = p => old.some(l => p.startsWith(`${l.scan.root}/`)); index.files = index.files.filter(([d, p]) => !gone(`${index.dirs[d]}/${p}`)); m.libraries = m.libraries.filter(l => !old.includes(l))
  for (const l of extra) {
    const root = l.entry.scan.root; index.dirs.push(...l.entry.includeDirs.filter(d => !index.dirs.includes(d)))
    const list = l.objects.map(o => ({ path: o.path, ...add(readFileSync(join(dir, o.bin)), o.path.endsWith('.a') ? 'a' : 'o') }))
    if (list[0]?.path.endsWith('.a')) l.entry.archive = list[0]; else l.entry.objects = list
    let at = index.dirs.indexOf(root); if (at < 0) at = index.dirs.push(root) - 1
    for (const [p, text] of l.headers) { const r = add(text, 'h'); index.files.push([at, p, r.sha256.slice(0, 32), r.size]) }
  }
  const own = Object.entries(OWN).map(([name, [text, ...deps]], i) => {
    const root = `/opt/pio-libs/banao/${name}`, r = add(text, 'h'); index.files.push([index.dirs.push(root) - 1, `${name}.h`, r.sha256.slice(0, 32), r.size])
    return { name, version: '', origin: 'allowed', includeDirs: [root], headers: [`${name}.h`], deps, objects: [], scan: { root, files: { [`${name}.h`]: [...text.matchAll(/#include (<[^>]+)>/g)].map(x => x[1]) }, sources: [], order: 60 + i } }
  })
  m.libraries = [...m.libraries.filter(l => !NO_LIBRARIES.includes(l.name)), ...extra.map(l => l.entry), ...own]
  m.headerIndex = add(JSON.stringify(index), 'json'); over.set(`boards/${board}.json`, Buffer.from(JSON.stringify(m)))
  return { m, index, over, gone, read: name => over.get(name) ?? plain(name) }
}
