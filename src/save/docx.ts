// Writes a Word file by hand: a zip, without squeezing, of a few XML files
import { clean, type Image, longDate, type Report, SAYS, WIRE } from './report'

const TABLE = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0 })
export function crc32(b: Uint8Array): number { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = TABLE[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0 }

export function zip(files: [name: string, data: string | Uint8Array][], made: Date): Uint8Array<ArrayBuffer> {
  const bytes = new TextEncoder(), rows = files.map(([name, data]) => { const b = typeof data === 'string' ? bytes.encode(data) : data; return { name: bytes.encode(name), b, crc: crc32(b), at: 0 } })
  const out = new Uint8Array(rows.reduce((s, r) => s + 76 + 2 * r.name.length + r.b.length, 22)), v = new DataView(out.buffer); let at = 0
  const u16 = (...n: number[]) => { for (const x of n) { v.setUint16(at, x, true); at += 2 } }, u32 = (...n: number[]) => { for (const x of n) { v.setUint32(at, x, true); at += 4 } }, put = (b: Uint8Array) => { out.set(b, at); at += b.length }
  const time = made.getHours() << 11 | made.getMinutes() << 5 | made.getSeconds() >> 1, day = Math.max(0, made.getFullYear() - 1980) << 9 | made.getMonth() + 1 << 5 | made.getDate()
  const about = (r: typeof rows[number]) => { u16(20, 0x800, 0, time, day); u32(r.crc, r.b.length, r.b.length); u16(r.name.length, 0) }
  for (const r of rows) { r.at = at; u32(0x04034B50); about(r); put(r.name); put(r.b) }
  const list = at
  for (const r of rows) { u32(0x02014B50); u16(20); about(r); u16(0, 0, 0); u32(0, r.at); put(r.name) }
  const size = at - list; u32(0x06054B50); u16(0, 0, rows.length, rows.length); u32(size, list); u16(0)
  return out
}

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', DOC = 'http://schemas.openxmlformats.org', W = `xmlns:w="${DOC}/wordprocessingml/2006/main"`, REL = `${DOC}/officeDocument/2006/relationships`
/** Safe inside XML. Characters that XML does not allow are taken out. */
export const xml = (s: string) => clean(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const run = (s: string, look = '') => `<w:r>${look && `<w:rPr>${look}</w:rPr>`}${s.split('\t').map(t => t && `<w:t xml:space="preserve">${xml(t)}</w:t>`).join('<w:tab/>')}</w:r>`
const para = (inner: string, style = '') => `<w:p>${style && `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>`}${inner}</w:p>`

function table(widths: number[], names: string[], rows: string[][]): string {
  const row = (cells: string[], top: boolean) => `<w:tr><w:trPr><w:cantSplit/>${top ? '<w:tblHeader/>' : ''}</w:trPr>${cells.map((c, i) => `<w:tc><w:tcPr><w:tcW w:w="${widths[i]}" w:type="dxa"/>${top ? '<w:shd w:val="clear" w:color="auto" w:fill="E8ECF5"/>' : ''}</w:tcPr>${para(c, 'Cell')}</w:tc>`).join('')}</w:tr>`
  return `<w:tbl><w:tblPr><w:tblStyle w:val="Grid"/><w:tblW w:w="${widths.reduce((a, b) => a + b)}" w:type="dxa"/><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${widths.map(w => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>${row(names.map(n => run(n, '<w:b/><w:bCs/>')), true)}${rows.map(r => row(r, false)).join('')}</w:tbl>${para('', 'Cell')}`
}
function picture({ width, height }: Image, about: string): string {
  const EMU = 914400, k = Math.min(6.26 * EMU / width, 4.6 * EMU / height), x = Math.max(1, Math.round(width * k)), y = Math.max(1, Math.round(height * k)), A = `${DOC}/drawingml/2006`
  return para(`<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${x}" cy="${y}"/><wp:docPr id="1" name="Circuit" descr="${xml(about)}"/><a:graphic xmlns:a="${A}/main"><a:graphicData uri="${A}/picture"><pic:pic xmlns:pic="${A}/picture"><pic:nvPicPr><pic:cNvPr id="1" name="circuit.jpg"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rId3"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${x}" cy="${y}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`)
}

const style = (id: string, name: string, p: string, r: string, type = 'paragraph') => `<w:style w:type="${type}" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/><w:qFormat/>${p && `<w:pPr>${p}</w:pPr>`}<w:rPr>${r}</w:rPr></w:style>`
const size = (n: number) => `<w:sz w:val="${n}"/><w:szCs w:val="${n}"/>`, bold = '<w:b/><w:bCs/>'
const line = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(s => `<w:${s} w:val="single" w:sz="4" w:space="0" w:color="A9AEBC"/>`).join('')
const STYLES = `${HEAD}<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Nirmala UI"/>${size(22)}<w:lang w:val="en-GB"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>${style('Title', 'Title', '<w:spacing w:after="60"/>', bold + size(44))}${style('Heading1', 'heading 1', '<w:keepNext/><w:spacing w:before="280" w:after="100"/><w:outlineLvl w:val="0"/>', bold + size(30))}${style('Heading2', 'heading 2', '<w:keepNext/><w:spacing w:before="160" w:after="80"/><w:outlineLvl w:val="1"/>', bold + size(24))}${style('Cell', 'Table text', '<w:spacing w:before="30" w:after="30"/>', size(21))}${style('Code', 'Code', '<w:tabs><w:tab w:val="left" w:pos="216"/><w:tab w:val="left" w:pos="432"/><w:tab w:val="left" w:pos="648"/><w:tab w:val="left" w:pos="864"/></w:tabs><w:spacing w:after="0"/>', `<w:rFonts w:ascii="Courier New" w:hAnsi="Courier New" w:cs="Nirmala UI"/><w:noProof/>${size(18)}`)}
<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style><w:style w:type="table" w:styleId="Grid"><w:name w:val="Table Grid"/><w:basedOn w:val="TableNormal"/><w:tblPr><w:tblBorders>${line}</w:tblBorders></w:tblPr></w:style></w:styles>`

export function makeDocx(r: Report): Uint8Array<ArrayBuffer> {
  const field = (name: string) => `<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> ${name} </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r>${run('1')}<w:r><w:fldChar w:fldCharType="end"/></w:r>`
  const body = [
    para(run(r.title), 'Title'), para(run(`${longDate(r.made)}. ${SAYS.by}.`)),
    r.picture ? picture(r.picture, `Drawing of ${r.title}`) + (r.wires.length ? para(run(SAYS.picture)) : '') : r.parts.length ? para(run(SAYS.noPicture)) : '',
    para(run('Parts'), 'Heading1'), r.parts.length ? table([1250, 3640, 4130], ['How many', 'Part', 'Good to know'], r.parts.map(p => [run(String(p.count)), run(p.name), run(p.detail)])) : para(run(SAYS.noParts)),
    para(run('Wires'), 'Heading1'), r.wires.length ? '' : para(run(SAYS.noWires)),
    ...r.wires.map(g => para(run(g.title), 'Heading2') + table([800, 3480, 3480, 1260], ['Wire', 'From', 'To', 'Colour'], g.list.map(w => [run(String(w.n)), run(w.from), run(w.to), run(w.color === 'white' ? '\u25A1 ' : '\u25A0 ', w.color === 'white' ? '' : `<w:color w:val="${WIRE[w.color]}"/>`) + run(w.color)]))),
    para(run('Code'), 'Heading1'), r.code.length ? '' : para(run(SAYS.noCode)),
    ...r.code.flatMap(f => [r.code.length > 1 ? para(run(f.name), 'Heading2') : '', ...f.lines.map(l => para(l && run(l), 'Code'))]),
  ].join('')
  const type = (part: string, kind: string) => `<Override PartName="/${part}.xml" ContentType="application/vnd.openxmlformats-${kind}+xml"/>`, word = 'officedocument.wordprocessingml'
  const rels = (all: [string, string][]) => `${HEAD}<Relationships xmlns="${DOC}/package/2006/relationships">${all.map(([t, to], i) => `<Relationship Id="rId${i + 1}" Type="${t}" Target="${to}"/>`).join('')}</Relationships>`
  const when = r.made.toISOString().replace(/\.\d+/, '')
  return zip([
    ['[Content_Types].xml', `${HEAD}<Types xmlns="${DOC}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpg" ContentType="image/jpeg"/>${type('word/document', `${word}.document.main`)}${type('word/styles', `${word}.styles`)}${type('word/footer1', `${word}.footer`)}${type('word/settings', `${word}.settings`)}${type('docProps/core', 'package.core-properties')}</Types>`],
    ['_rels/.rels', rels([[`${REL}/officeDocument`, 'word/document.xml'], [`${DOC}/package/2006/relationships/metadata/core-properties`, 'docProps/core.xml']])],
    ['docProps/core.xml', `${HEAD}<cp:coreProperties xmlns:cp="${DOC}/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xml(r.title)}</dc:title><dc:creator>Banao</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${when}</dcterms:created></cp:coreProperties>`],
    ['word/document.xml', `${HEAD}<w:document ${W} xmlns:r="${REL}" xmlns:wp="${DOC}/drawingml/2006/wordprocessingDrawing"><w:body>${body}<w:sectPr><w:footerReference w:type="default" r:id="rId2"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1304" w:right="1440" w:bottom="1304" w:left="1440" w:header="708" w:footer="600" w:gutter="0"/></w:sectPr></w:body></w:document>`],
    ['word/_rels/document.xml.rels', rels([[`${REL}/styles`, 'styles.xml'], [`${REL}/footer`, 'footer1.xml'], ...(r.picture ? [[`${REL}/image`, 'media/circuit.jpg'] as [string, string]] : []), [`${REL}/settings`, 'settings.xml']])],
    ['word/styles.xml', STYLES],
    // Without this, Word says "Compatibility Mode" in the title of its window
    ['word/settings.xml', `${HEAD}<w:settings ${W}><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`],
    ['word/footer1.xml', `${HEAD}<w:ftr ${W}>${para(run(`${SAYS.by}. Page `) + field('PAGE') + run(' of ') + field('NUMPAGES'), 'Cell')}</w:ftr>`],
    ...(r.picture ? [['word/media/circuit.jpg', r.picture.jpeg] as [string, Uint8Array]] : []),
  ], r.made)
}
