// Python libraries that are not in MicroPython itself. Like on a real board they lie beside main.py, and only those that the code asks for.
export interface PyFile { name: string; text: string }
const ALL: Record<string, { load(): Promise<{ default: string }>; needs?: string[] }> = {
  ssd1306: { load: () => import('./libs/ssd1306.py?raw') },
  lcd_api: { load: () => import('./libs/lcd_api.py?raw') },
  i2c_lcd: { load: () => import('./libs/i2c_lcd.py?raw'), needs: ['lcd_api'] },
  hcsr04: { load: () => import('./libs/hcsr04.py?raw') },
  tm1637: { load: () => import('./libs/tm1637.py?raw') },
  bme280: { load: () => import('./libs/bme280.py?raw') },
}
/** The modules that a program names after import or from */
export const importsOf = (code: string) => [...new Set(code.split('\n').flatMap(row => { const from = /^\s*from\s+(\w+)/.exec(row), all = /^\s*import\s+([^#]+)/.exec(row); return from ? [from[1]] : all ? all[1].split(',').map(x => x.trim().split(/[\s.]/)[0]) : [] }))]
const plain = async (name: string, load: () => Promise<{ default: string }>): Promise<PyFile> => ({ name, text: (await load()).default.replace(/\r\n/g, '\n') })
/** The files that a module needs: its own, and those it asks for. None for a module that is in MicroPython. */
export const filesOf = (name: string): string[] => Object.hasOwn(ALL, name) ? [...(ALL[name].needs ?? []), name] : []
export async function filesFor(code: string): Promise<PyFile[]> {
  return Promise.all([...new Set(importsOf(code).flatMap(filesOf))].map(n => plain(`${n}.py`, ALL[n].load)))
}
/** What lies on the simulated board: the libraries, the program as main.py, and for a program with Wi-Fi a way to safe pages (https) without keys */
export async function boardFiles(code: string): Promise<PyFile[]> {
  const safe = importsOf(code).includes('network') ? [plain('ssl.py', () => import('./libs/ssl.py?raw')), plain('boot.py', () => import('./libs/boot.py?raw'))] : []
  return [...await Promise.all(safe), ...await filesFor(code), { name: 'main.py', text: code }]
}
