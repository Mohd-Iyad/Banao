import { signal } from '@preact/signals'
/** Which window of the Extras menu is open. Any page can set it, such as "Browse examples" on the empty table. */
export const panel = signal<'examples' | 'hide' | 'goal' | 'upload' | null>(null)
