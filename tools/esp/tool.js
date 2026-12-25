// Runs one tool of the compiler. The worker is closed afterwards, so its memory is free at once.
import { factoryFromSource, runTool } from 'arduino-wasm/driver'
onmessage = async ({ data: { tool, argv, opts } }) => {
  try { postMessage({ done: await runTool({ ...tool, factory: factoryFromSource(tool.js) }, argv, opts) }) } catch (e) { postMessage({ error: String(e?.stack ?? e) }) }
}
