// The serial port (USART0). avr8js has one, but it has no second buffer for sending or receiving, sends even
// when Serial.begin was never called, and can lose a received byte when another register is written.
import { usart0Config as reg, type CPU } from 'avr8js'

const RXC = 0x80, TXC = 0x40, UDRE = 0x20, OVERRUN = 0x08, DOUBLE_SPEED = 0x02
const RXEN = 0x10, TXEN = 0x08

export interface Usart {
  /** Queue bytes from the computer. They arrive at the speed of the port, once it is switched on. */
  receive(bytes: Uint8Array): void
  readonly sending: boolean
  readonly receiving: boolean
}

/** `onEnabled` is called when the port takes over or gives back pins 0 and 1 */
export function createUsart(cpu: CPU, onSend: (byte: number) => void, onEnabled: () => void): Usart {
  const { data, writeHooks, readHooks } = cpu
  const interrupt = (address: number, mask: number, constant: boolean) =>
    ({ address, flagRegister: reg.UCSRA, flagMask: mask, enableRegister: reg.UCSRB, enableMask: mask, constant })
  const received = interrupt(reg.rxCompleteInterrupt, RXC, true)
  const empty = interrupt(reg.dataRegisterEmptyInterrupt, UDRE, true)
  const sent = interrupt(reg.txCompleteInterrupt, TXC, false)

  let shifting = false
  /** The byte waiting behind the one being sent, or -1 */
  let waiting = -1
  /** Received bytes the program has not read. The chip holds two. */
  const inbox: number[] = []
  let queue: number[] = []
  let queueAt = 0
  let arriving = false

  data[reg.UCSRA] = UDRE
  data[reg.UCSRC] = 0x06

  function charCycles(): number {
    const c = data[reg.UCSRC]
    const size = ((c >> 1) & 3) | (data[reg.UCSRB] & 4)
    const bits = 1 + (size === 7 ? 9 : 5 + (size & 3)) + (c & 0x20 ? 1 : 0) + (c & 0x08 ? 2 : 1)
    const divisor = ((data[reg.UBRRH] & 15) << 8) | data[reg.UBRRL]
    return (divisor + 1) * (data[reg.UCSRA] & DOUBLE_SPEED ? 8 : 16) * bits
  }

  function send(byte: number): void {
    shifting = true
    onSend(byte)
    cpu.addClockEvent(finishSending, charCycles())
  }
  function finishSending(): void {
    shifting = false
    if (waiting < 0) { cpu.setInterruptFlag(sent); return }
    const byte = waiting
    waiting = -1
    send(byte)
    cpu.setInterruptFlag(empty)
  }

  function nextArrival(): void {
    if (arriving || queueAt >= queue.length || !(data[reg.UCSRB] & RXEN)) return
    arriving = true
    cpu.addClockEvent(arrive, charCycles())
  }
  function arrive(): void {
    arriving = false
    const byte = queue[queueAt++]
    if (queueAt === queue.length) { queue = []; queueAt = 0 }
    if (data[reg.UCSRB] & RXEN) {
      if (inbox.length < 2) inbox.push(byte)
      else data[reg.UCSRA] |= OVERRUN
      cpu.setInterruptFlag(received)
    }
    nextArrival()
  }

  writeHooks[reg.UCSRA] = value => {
    cpu.clearInterruptByFlag(sent, value)
    data[reg.UCSRA] = (data[reg.UCSRA] & 0xfc) | (value & 0x03)
    return true
  }
  writeHooks[reg.UCSRB] = (value, old) => {
    data[reg.UCSRB] = value
    if (!(value & RXEN)) { inbox.length = 0; cpu.clearInterrupt(received) }
    for (const i of [received, empty, sent]) cpu.updateInterruptEnable(i, value)
    if ((value ^ old) & (RXEN | TXEN)) onEnabled()
    nextArrival()
    return true
  }
  writeHooks[reg.UDR] = value => {
    // Without Serial.begin the sender is off and the byte goes nowhere
    if (!(data[reg.UCSRB] & TXEN)) return true
    if (!shifting) send(value)
    else if (waiting < 0) { waiting = value; cpu.clearInterrupt(empty) }
    return true
  }
  readHooks[reg.UDR] = () => {
    const byte = inbox.shift() ?? 0
    data[reg.UCSRA] &= ~OVERRUN
    if (!inbox.length) cpu.clearInterrupt(received)
    return byte
  }

  return {
    receive(bytes) { for (const b of bytes) queue.push(b); nextArrival() },
    get sending() { return (data[reg.UCSRB] & TXEN) !== 0 },
    get receiving() { return (data[reg.UCSRB] & RXEN) !== 0 },
  }
}
