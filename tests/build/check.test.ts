// The checks that stop a build: each one is shown a site that is wrong in one way
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { build } from 'vite'
import { beforeAll, describe, expect, it } from 'vitest'
import { ALL, MODELS } from '../../src/app/credits'
import { advancedFiles, checkBuild, type File, LIMITS, MODEL_LIMITS, packageFaults, packageOf, tooHeavy, unlisted, weigh } from '../../tools/check-build'
import { offlineFiles } from '../../tools/offline-files'

process.env.NODE_ENV = 'production'
const names = (dir: string) => readdirSync(dir, { recursive: true, withFileTypes: true }).filter(f => f.isFile()).map(f => join(f.parentPath, f.name).replaceAll('\\', '/').replace(/^public\//, ''))

describe('the list of authors and licences', () => {
  it('names everything in public', () => { expect(unlisted(names('public'))).toEqual([]) })
  it('has somebody and a licence in every entry', () => { for (const c of ALL) { expect(c.by, c.name).toBeTruthy(); expect(c.licence, c.name).toBeTruthy() } })
  it('notices a picture, model, sound, font or other file that nobody is named for', () => {
    const bad = ['models/new-part.glb', 'models/toString.glb', 'assets/photo-Ab12Cd34.png', 'beep.mp3', 'assets/other-font-Ab12Cd34.woff2', 'compiler/v1/new.wasm', 'programs/picture.svg', 'notes.txt']
    expect(unlisted([...bad, 'index.html', 'sw.js', 'favicon.svg', 'models/led.glb', 'assets/main-Ab12Cd34.js', 'programs/index.json', 'assets/atkinson-hyperlegible-next-latin-400-normal-FfmJh7DR.woff2'])).toEqual(bad)
  })
  it('lets no * cover a picture', () => { expect(unlisted(['x/a.png', 'x/a.txt'], [{ name: '', what: '', by: 'a', licence: 'b', files: ['x/*'] }], {})).toEqual(['x/a.png']) })
})
describe('code packages', () => {
  it('knows which package a module is from', () => {
    expect(packageOf('C:\\x\\node_modules\\@codemirror\\view\\dist\\index.js')).toBe('@codemirror/view'); expect(packageOf('/x/node_modules/three/build/three.core.js')).toBe('three')
    expect(packageOf('/x/node_modules/three/examples/jsm/libs/meshopt_decoder.module.js')).toBe('meshoptimizer'); expect(packageOf('/x/node_modules/three/examples/jsm/libs/fflate.module.js')).toBe('three/examples/jsm/libs/fflate.module.js')
    expect(packageOf('/x/src/compiler/vendor/ArduinoJson.h?raw')).toBe('vendor/ArduinoJson'); expect(packageOf('/x/src/compiler/worker.ts')).toBeNull()
  })
  it('notices a package that is not listed, and a notice that is not on the page', () => {
    const licence = () => 'MIT License\n\nCopyright (c) 2020 Somebody\n'
    expect(packageFaults(['preact'], '... Copyright (c) 2020 Somebody ...', licence)).toEqual([])
    expect(packageFaults(['preact'], 'nothing', licence)[0]).toContain('is not on the Credits page'); expect(packageFaults(['left-pad'], 'Copyright (c) 2020 Somebody', licence)[0]).toContain('left-pad'); expect(packageFaults(['preact'], 'x', () => '')[0]).toContain('by hand')
  })
})
describe('weight', () => {
  const file = (path: string, packed: number): File => ({ path, bytes: packed, packed }), check = (...f: File[]) => tooHeavy(f, weigh(f, ['a.js', 'b.js'], [], ['b.js']))
  it('is fine at the limit and not above it, and names the file', () => {
    expect(check(file('a.js', LIMITS.first))).toEqual([]); expect(check(file('a.js', LIMITS.first + 1))[0]).toMatch(/^First visit.*a\.js/)
    expect(check(file('b.js', LIMITS.advanced + 1))[0]).toMatch(/^Advanced extras.*b\.js/)
    expect(check(file('compiler/x.wasm', LIMITS.compiler + 1))[0]).toMatch(/^Compiler.*x\.wasm/)
  })
  it('counts sw.js, and leaves out what comes later', () => { const f = [file('a.js', 1), file('sw.js', 2), file('models/z.glb', 4)]; expect(weigh(f, ['a.js'], ['models/z.glb'], [])[0].packed).toBe(3) })
  it.each([['led', 'small'], ['relay', 'module'], ['uno', 'board']] as const)('%s has the limit of a %s', (name, size) => {
    expect(check(file(`models/${name}.glb`, MODEL_LIMITS[size]))).toEqual([]); expect(check(file(`models/${name}.glb`, MODEL_LIMITS[size] + 1))[0]).toContain(`models/${name}.glb`)
  })
  it('all present models fit', () => { expect(tooHeavy(names('public/models').map(p => ({ path: p, bytes: readFileSync(`public/${p}`).length, packed: 0 })), [])).toEqual([]); expect(Object.keys(MODELS).length).toBeGreaterThan(40) })
  it('finds what only Advanced mode loads', () => {
    const c = (facadeModuleId: string, imports: string[], dynamicImports: string[], css: string[] = []) => ({ facadeModuleId, imports, dynamicImports, viteMetadata: { importedCss: new Set(css) } })
    expect(advancedFiles({ main: c('/index.html', [], ['bar']), bar: c('/x/src/instruments/InstrumentsBar.tsx', ['shared'], ['scope']), shared: c('', [], []), scope: c('', ['shared', 'waves'], [], ['scope.css']), waves: c('', [], []) }).sort()).toEqual(['scope', 'scope.css', 'waves'])
  })
})
describe('a real build', () => {
  const at = resolve('.scratch/build-test/small'), bar = 'src/instruments/InstrumentsBar.tsx'
  beforeAll(() => {
    rmSync(at, { recursive: true, force: true }); mkdirSync(join(at, 'src/instruments'), { recursive: true }); mkdirSync(join(at, 'public/models'), { recursive: true })
    writeFileSync(join(at, 'index.html'), '<html><head></head><script type="module" src="/main.ts"></script></html>'); writeFileSync(join(at, 'main.ts'), `import('./${bar}')`)
    writeFileSync(join(at, bar), "export const x = () => import('./Scope')"); writeFileSync(join(at, 'src/instruments/Scope.ts'), 'export const y = 1; console.log(y)'); writeFileSync(join(at, 'public/sw.js'), readFileSync('public/sw.js'))
  })
  const run = () => { const check = checkBuild(); return build({ configFile: false, root: at, base: './', logLevel: 'silent', plugins: [offlineFiles(async () => ['models/rtc.glb']), check.page], build: { outDir: 'dist', emptyOutDir: true } }) }
  it('passes, then stops at a file without a name and at a model that is too large', async () => {
    await run()
    const sw = () => readFileSync(join(at, 'dist/sw.js'), 'utf8')
    writeFileSync(join(at, 'public/models/rtc.glb'), 'x'); await run(); expect(sw()).toContain('const LATER = ["models/rtc.glb"]')
    writeFileSync(join(at, 'public/models/mystery.glb'), 'x'); await expect(run()).rejects.toThrow(/models\/mystery\.glb.*mystery: \['small', 'Who made it'\]/); rmSync(join(at, 'public/models/mystery.glb'))
    writeFileSync(join(at, 'public/models/led.glb'), Buffer.alloc(15 * 1024 + 1)); await expect(run()).rejects.toThrow(/models\/led\.glb: 15\.0 KB/); rmSync(join(at, 'public/models/led.glb'))
  })
})
