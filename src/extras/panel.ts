import { signal } from '@preact/signals'
/** Which window of the Examples and Extras buttons is open. Any page can set it, such as the empty table. */
export const panel = signal<'examples' | 'hide' | 'goal' | 'libraries' | null>(null)
