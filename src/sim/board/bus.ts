// The two-wire bus (I2C): the chip's own hardware talks, and the parts on SDA and SCL answer. Each byte takes as long as it does in real life.
import type { AVRTWI, CPU } from 'avr8js'
import type { BoardHost } from './types'

export function joinBus(cpu: CPU, twi: AVRTWI, host: BoardHost): void {
  const { bus } = host; if (!bus) return
  let open = false
  const later = (what: () => void) => cpu.addClockEvent(what, Math.round(9 * cpu.data[0xb8] * 2 + 9 * 16))
  twi.eventHandler = {
    start: () => twi.completeStart(),
    stop: () => { open = false; twi.completeStop() },
    connectToSlave: (address, write) => later(() => { open = bus.open(address, write); twi.completeConnect(open) }),
    writeByte: byte => later(() => { if (open) bus.write(byte); twi.completeWrite(open) }),
    readByte: () => later(() => twi.completeRead(open ? bus.read() : 0xff)),
  } as AVRTWI['eventHandler']
}
