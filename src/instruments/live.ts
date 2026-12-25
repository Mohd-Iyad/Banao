// Makes the page of a board behave inside its closed frame
export const quoted = (s: string) => JSON.stringify(s).replace(/</g, '\\u003c')
/** A page cannot change what "location" means, so the usual ways to go to another page are turned into our own */
export const live = (page: string, here: string) => page
  .replace(/(?<!\b(?:let|var|const)\s+|[.\w$])(?:(?:window|document|self)\s*\.\s*)?location(?:\s*\.\s*href)?\s*=(?!=)/g, 'bzPage.href=')
  .replace(/(?<![.\w$])(?:(?:window|document|self)\s*\.\s*)?location\s*\.\s*(assign|replace|reload)\s*\(/g, 'bzPage.$1(')
  .replace(/(?<![.\w$])(?:(?:window|document|self)\s*\.\s*)?location\s*\.\s*(href|hostname|host|protocol|origin|port|pathname|search|hash)\b/g, 'bzPage.$1')
  .replace(/<meta[^>]*http-equiv=["']?refresh[^>]*>/gi, m => {
    const c = /content=["']?\s*(\d+)(?:\s*[;,]\s*url=['"]?([^"'>\s]+))?/i.exec(m)
    return c ? `<script>setTimeout(()=>{bzPage.href=${quoted(c[2] ?? here)}},${+c[1] * 1000})</script>` : ''
  })

/** Most files of its own that a page may ask for */
const MOST = 12
/** A page may keep its style and its script in files on the board. The closed frame cannot fetch them, so they are put into the page. */
export async function withFiles(page: string, here: string, get: (path: string) => Promise<string | null>): Promise<string> {
  const tags = [...page.matchAll(/<link\b[^>]*>|<script\b[^>]*\bsrc\s*=[^>]*>\s*<\/script>/gi)]; let out = '', from = 0, n = 0
  for (const t of tags) {
    const script = /^<script/i.test(t[0]), at = (script ? /\bsrc\s*=\s*["']?([^"'\s>]+)/i : /\bhref\s*=\s*["']?([^"'\s>]+)/i).exec(t[0])?.[1]
    if (!at || /^([a-z]+:|\/\/)/i.test(at) || !script && !/\brel\s*=\s*["']?stylesheet/i.test(t[0]) || ++n > MOST) continue
    const text = await get(at[0] === '/' ? at : here.replace(/[?#].*$/, '').replace(/[^/]*$/, '') + at); if (text === null) continue
    out += page.slice(from, t.index) + (script ? `<script${/\btype\s*=\s*["']?module/i.test(t[0]) ? ' type="module"' : ''}>${text.replace(/<\/script/gi, '<\\/script')}</script>` : `<style>${text.replace(/<\/style/gi, '<\\/style')}</style>`); from = t.index + t[0].length
  }
  return out + page.slice(from)
}
