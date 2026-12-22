import type { CompileResult } from './types'
/** Placeholder until the compiler worker is connected */
export const compile = async (_code: string): Promise<CompileResult> => ({ ok: false, problems: [] })
export const preloadCompiler = () => {}
