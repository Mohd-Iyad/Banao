/** The code of a class out of what somebody typed or pasted: the code itself, or the whole link */
export function codeIn(text: string): string | null { const c = (/#c=([^&\s]*)/i.exec(text)?.[1] ?? text).toUpperCase().replace(/[\s-]/g, ''); return /^[A-Z0-9]{6}$/.test(c) ? c : null }
