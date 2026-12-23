// Makes the page of a board behave inside its closed frame
export const quoted = (s: string) => JSON.stringify(s).replace(/</g, '\\u003c')
/** A page cannot change what "location" means, so the usual ways to go to another page are turned into our own */
export const live = (page: string, here: string) => page
  .replace(/(?<!\b(?:let|var|const)\s+|[.\w$])(?:(?:window|document|self)\s*\.\s*)?location(?:\s*\.\s*href)?\s*=(?!=)/g, 'bzPage.href=')
  .replace(/(?<![.\w$])(?:(?:window|document|self)\s*\.\s*)?location\s*\.\s*(assign|replace|reload)\s*\(/g, 'bzPage.$1(')
  .replace(/<meta[^>]*http-equiv=["']?refresh[^>]*>/gi, m => {
    const c = /content=["']?\s*(\d+)(?:\s*[;,]\s*url=['"]?([^"'>\s]+))?/i.exec(m)
    return c ? `<script>setTimeout(()=>{bzPage.href=${quoted(c[2] ?? here)}},${+c[1] * 1000})</script>` : ''
  })
