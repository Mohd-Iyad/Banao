// U8g2 sketches name the chip of their screen. Banao's OLED has one chip and two wires, so other names get plain help instead of a hard message.
import { scan } from './scan.ts'
import type { CodeProblem } from './types.ts'

const FITS = /^(?:U8G2_SSD1306_128X(?:64_(?:NONAME|VCOMH0|ALT0)|32_UNIVISION)_[12F]|U8X8_SSD1306_128X(?:64_(?:NONAME|VCOMH0|ALT0)|32_UNIVISION))_HW_I2C$/
const PICTURES = /^u8[gx][28]_font_\w*(?:iconic|emoji|symbol|siji|streamline|battery|cursor|unifont_t_\d|weather|animals|twemoji)/i

export function screenMistakes(code: string): CodeProblem[] {
  if (!/U8[gx][28]lib/i.test(code)) return []
  const s = scan(code), out: CodeProblem[] = []
  for (const t of s.tokens) if (t.k === 'w' && !out.some(p => p.line === t.line)) {
    if (/^U8(?:G2|X8)_\w+_(?:I2C|SPI|8080|6800)$/.test(t.v) && !FITS.test(t.v)) {
      const now = t.v.startsWith('U8X8') ? 'U8X8_SSD1306_128X64_NONAME_HW_I2C' : `U8G2_SSD1306_128X64_NONAME_${/_([12F])_/.exec(t.v)?.[1] ?? 'F'}_HW_I2C`, line = s.lines[t.line - 1]
      // Other kinds name their wires between the brackets; this kind needs only how the picture is turned
      const text = line.replace(new RegExp(`${t.v}(\\s+\\w+\\s*)\\((?:[^()]|\\([^()]*\\))*\\)`), (_, name: string) => `${now}${name}(${now.startsWith('U8X8') ? '' : `${/U8G2_(?:R[0-3]|MIRROR\w*)/.exec(line)?.[0] ?? 'U8G2_R0'}, `}U8X8_PIN_NONE)`)
      out.push({ line: t.line, title: `Line ${t.line}: Banao's OLED screen is another kind.`, help: `It has the chip SSD1306, 128 by 64 dots, and uses the wires SDA and SCL. Its name is ${now}.`, raw: `other screen: ${t.v}`, ...(text !== line && { fix: { label: 'Use the name of this screen', line: t.line, text } }) })
    } else if (PICTURES.test(t.v)) out.push({ line: t.line, title: `Line ${t.line}: Banao does not have the small pictures of this font.`, help: 'Use a font with letters, such as u8g2_font_6x10_tf, or draw the picture with drawXBMP.', raw: `other font: ${t.v}` })
  }
  return out
}
