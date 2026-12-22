// Every colour used in the part drawings. Three flat tones each: base, light, dark. The 3D models use the same ones.
export type Tones = readonly [base: string, light: string, dark: string]

export const INK = '#141A2C', CREAM = '#FFFAF0', SOFT = '#4A5063', HOLE = '#403C38', SOCKET = '#0B0F1B', SOCKET_RIM = '#6B738B'
export const BOARD: Tones = ['#4566B5', '#6885CC', '#324D92'], BOARD_EDGE = '#D9B98A'
export const GREEN: Tones = ['#1B705B', '#3C9079', '#125143']
export const NAVY: Tones = ['#39415A', '#565F7C', '#272D42']
export const PLASTIC: Tones = ['#2B3040', '#4A5168', '#1D2130']
export const METAL: Tones = ['#D8D2C4', '#F1EDE3', '#ABA392']
export const BREAD: Tones = ['#F4EAD6', '#FFFAF0', '#DDCEB0']
export const RED: Tones = ['#BA3627', '#E07F6E', '#8C2519']
export const YELLOW: Tones = ['#FBDC79', '#FFF0BC', '#D6AC3E']
export const FROST: Tones = ['#E9E6EC', '#FFFFFF', '#C3BECB']
export const SKY: Tones = ['#A9C3F5', '#D3E0FB', '#7D9CDB']
export const TAN: Tones = ['#E6CDA0', '#F7E8CB', '#C6A670']
export const CERAMIC: Tones = ['#D9924A', '#F0BE86', '#AE6B2A']
export const COPPER: Tones = ['#C77B3B', '#EBB27C', '#94531F']
export const LEAF: Tones = ['#21886E', '#6FC2AB', '#135A48']
export const BLUE: Tones = ['#3F6FD8', '#9DBBF7', '#264A9C']
export const WIRE = { black: '#2B3040', red: '#BA3627', orange: '#E57800', brown: '#7A4A22' } as const
export const PLUS = '#AE231C', MINUS = '#1D5A86'
/** Glow of a lit LED, by the LED's colour */
export const GLOW: Record<string, string> = { red: '#FF4B36', yellow: '#FFC53D', green: '#3FE08A', blue: '#4F8DFF', white: '#FFDF85' }
/** Resistor colour code, 0 to 9, then gold for 5% */
export const BANDS = ['#1B1B1F', '#6B3D14', '#BA3627', '#E57800', '#F5CF3F', '#21886E', '#2A4BA0', '#7A4F9A', '#8A8D96', '#FFFFFF'] as const, GOLD = '#C99A2E', SILVER = '#B9BCC4'
