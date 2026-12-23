/** `lit`: the two breadboard holes in the tile light up when loading ends */
export function Logo({ lit = false, label = 'Banao' }: { lit?: boolean; label?: string }) {
  return <svg class="logo" viewBox="0 0 488 100" role="img" aria-label={label}>
    <path fill="#2A4BA0" d="M20 0H80A20 20 0 0 1 100 20V80A20 20 0 0 1 80 100H20A20 20 0 0 1 0 80V20A20 20 0 0 1 20 0Z"/>
    <path fill="#FFFAF0" d="M22 16H56A20 20 0 0 1 72 48A20 20 0 0 1 60 84H22A2 2 0 0 1 20 82V74A2 2 0 0 1 22 72H60A8 8 0 0 0 60 56H22A2 2 0 0 1 20 54V46A2 2 0 0 1 22 44H56A8 8 0 0 0 56 28H22A2 2 0 0 1 20 26V18A2 2 0 0 1 22 16Z"/>
    <g transform="translate(126)" fill="#141A2C" fill-rule="evenodd"><path d="M6 0H36C52 0 63 10 63 26C63 35 59 42 53 46C62 50 69 59 69 71C69 88 57 100 40 100H6A6 6 0 0 1 0 94V6A6 6 0 0 1 6 0ZM19 17V40H34C40.5 40 44 35.5 44 28.5S40.5 17 34 17ZM19 57V83H39C46 83 50 77.5 50 70S46 57 39 57Z"/></g>
    <g transform="translate(203)" fill="#141A2C" fill-rule="evenodd"><path d="M28 30C11 30 0 44 0 65S11 100 28 100S53 86 53 65S44 30 28 30ZM31 47C39 47 43 54 43 65S39 83 31 83S19 76 19 65S23 47 31 47Z"/><path d="M48 30H57A5 5 0 0 1 62 35V95A5 5 0 0 1 57 100H48A5 5 0 0 1 43 95V35A5 5 0 0 1 48 30Z"/></g>
    <g transform="translate(279)" fill="#141A2C" fill-rule="evenodd"><path d="M5 30H14A5 5 0 0 1 19 35V95A5 5 0 0 1 14 100H5A5 5 0 0 1 0 95V35A5 5 0 0 1 5 30Z"/><path d="M12 52C17 37 26 30 37 30C51 30 59 39 59 54V95A5 5 0 0 1 54 100H45A5 5 0 0 1 40 95V58C40 51 37 47 30.5 47C23 47 19 52 19 60H12Z"/></g>
    <g transform="translate(349)" fill="#141A2C" fill-rule="evenodd"><path d="M28 30C11 30 0 44 0 65S11 100 28 100S53 86 53 65S44 30 28 30ZM31 47C39 47 43 54 43 65S39 83 31 83S19 76 19 65S23 47 31 47Z"/><path d="M48 30H57A5 5 0 0 1 62 35V95A5 5 0 0 1 57 100H48A5 5 0 0 1 43 95V35A5 5 0 0 1 48 30Z"/></g>
    <g transform="translate(422)" fill="#141A2C" fill-rule="evenodd"><path d="M33 30C12.5 30 0 44 0 65S12.5 100 33 100S66 86 66 65S53.5 30 33 30ZM33 47C42 47 47 54 47 65S42 83 33 83S19 76 19 65S24 47 33 47Z"/></g>
    <path fill={lit ? '#FBDC79' : '#FFFAF0'} d="M20 31.5H29V40.5H20ZM20 59.5H29V68.5H20Z"/>
  </svg>
}
