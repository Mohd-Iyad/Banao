// Packs the small server of live classes into one file: node tools/server.ts <where>. On Vercel that is api/banao.js of the site.
import { dirname, resolve, basename } from 'node:path'
import { build } from 'vite'

const to = resolve(process.argv[2] ?? 'dist-server/banao.js')
await build({ configFile: false, publicDir: false, logLevel: 'warn', ssr: { noExternal: true }, build: { ssr: 'server/api.ts', outDir: dirname(to), emptyOutDir: false, target: 'node20', minify: false, rolldownOptions: { output: { entryFileNames: basename(to), format: 'es' } } } })
console.log(`The server of live classes is in ${to}`)
