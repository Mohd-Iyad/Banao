import { signal } from '@preact/signals'
export type Tab = 'meter' | 'inputs' | 'problems' | 'supply' | 'generator' | 'scope' | 'logic' | 'schematic'
export const tab = signal<Tab>('meter')
/** More room for the oscilloscope and the schematic */
export const tall = signal<Partial<Record<Tab, boolean>>>({ scope: false, logic: true, schematic: true })
