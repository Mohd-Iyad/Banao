import { signal } from '@preact/signals'
export type Tab = 'meter' | 'inputs' | 'problems' | 'supply' | 'generator' | 'scope' | 'logic' | 'schematic' | 'web' | 'messages' | 'shut'
export const tab = signal<Tab>('meter')
/** More room for the oscilloscope and the schematic */
export const tall = signal<Partial<Record<Tab, boolean>>>({ scope: false, logic: true, schematic: true, web: true, messages: true, shut: true })
/** Does this code send messages? */
export const sendsMessages = (text: string) => /\bPubSubClient\s+\w+/.test(text)
/** Does this code answer with web pages of its own? */
export const servesPages = (text: string) => /\b(ESP8266)?WebServer\s+\w+/.test(text)
