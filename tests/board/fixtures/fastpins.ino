// Direct port writes and a pin change interrupt
ISR(PCINT0_vect) { PINB = _BV(5); }
void setup() { DDRB = _BV(0) | _BV(5); PCICR = _BV(PCIE0); PCMSK0 = _BV(4); }
void loop() { PORTB |= _BV(0); PORTB &= ~_BV(0); }
