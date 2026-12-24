import type { ComponentChildren } from 'preact'
import { BackButton } from './BackButton'
import { goHome } from './place'

/** The way back. It stands at the top left of its page, always; whatever leads onward is on the right. */
export const Back = ({ to = 'Home page', go = goHome, small }: { to?: string; go?: () => void; small?: boolean }) => <BackButton to={to} go={go} small={small} />
/** The first row of a page: back on the left, anything else on the right */
export const TopRow = ({ to, go, children }: { to?: string; go?: () => void; children?: ComponentChildren }) => <div class="toprow"><Back to={to} go={go} />{children && <div>{children}</div>}</div>
