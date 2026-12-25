import { signal } from '@preact/signals'
export type Tab = 'meter' | 'inputs' | 'problems' | 'supply' | 'generator' | 'words' | 'scope' | 'logic' | 'schematic' | 'web' | 'messages' | 'shut' | 'phone'
export const tab = signal<Tab>('meter')
/** More room for the oscilloscope and the schematic */
export const tall = signal<Partial<Record<Tab, boolean>>>({ scope: false, logic: true, words: false, schematic: true, web: true, messages: true, shut: true, phone: true })
/** Does this code send messages? */
export const sendsMessages = (text: string) => /\bPubSubClient\s+\w+/.test(text)
/** Does this code answer with web pages of its own? */
export const servesPages = (text: string) => /\b((ESP8266|Async)?WebServer\s+\w+|WiFiManager\s+\w+)/.test(text)
/** Does the board only make a Wi-Fi of its own, without joining another? */
export const ownWifi = (text: string) => /\bWiFi\s*\.\s*softAP\s*\(|\bWiFiManager\s+\w+/.test(text) && !/\bWiFi\s*\.\s*begin\s*\(/.test(text)
/** Does this code use the Bluetooth inside the ESP32? */
export const talksToPhone = (text: string) => /^[ \t]*#[ \t]*include[ \t]*[<"](BLE(Device|Server|Peripheral)|NimBLEDevice|BluetoothSerial)\.h[>"]/m.test(text)
