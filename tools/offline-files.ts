// After a build: tells sw.js which files the site has, and marks index.html with the same build name.
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { gunzipSync } from 'node:zlib'
import type { Plugin } from 'vite'

const print = (b: Uint8Array | string) => createHash('sha256').update(b).digest('hex').slice(0, 16)
const mark = (build: string) => `\n<meta name="banao-build" content="${build}">`
/** Not needed to work without internet: old font formats, source maps, checksums */
const SKIP = /\.(map|woff)$|(^|\/)(\.|sw\.js$|SHA256SUMS$)/

export function offlineFiles(): Plugin {
  let out = ''
  return {
    name: 'banao-offline-files', apply: 'build', enforce: 'post',
    configResolved(c) { out = resolve(c.root, c.build.outDir) },
    closeBundle: {
      order: 'post', sequential: true,
      handler() {
        const sw = join(out, 'sw.js'), index = join(out, 'index.html'); if (!existsSync(sw) || !existsSync(index)) return
        const names = readdirSync(out, { recursive: true, withFileTypes: true }).filter(f => f.isFile()).map(f => relative(out, join(f.parentPath, f.name)).replaceAll('\\', '/')).filter(n => !SKIP.test(n)).sort()
        const files = names.map(n => {
          const b = readFileSync(join(out, n)), row: (string | number)[] = [n, b.length + (n === 'index.html' ? mark(print('')).length : 0), print(b)]
          if (n.endsWith('.gz')) row.push(print(gunzipSync(b)))
          return row
        })
        const code = readFileSync(sw, 'utf8'), build = print(JSON.stringify(files) + code)
        if (!code.includes("const BUILD = 'dev'") || !code.includes('const FILES = []')) throw new Error('sw.js has no place for the list of files')
        const filled = code.replace("const BUILD = 'dev'", `const BUILD = '${build}'`).replace('const FILES = []', () => `const FILES = ${JSON.stringify(files)}`)
        writeFileSync(sw, filled)
        writeFileSync(index, readFileSync(index, 'utf8').replace(/<head>/i, `$&${mark(build)}`))
      },
    },
  }
}
