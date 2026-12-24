import type { ComponentChildren } from 'preact'
import { goHome } from './place'

/** The way back. It stands at the top left of its page, always; whatever leads onward is on the right. */
export const Back = ({ to = 'Home page', go = goHome, small }: { to?: string; go?: () => void; small?: boolean }) => <button type="button" class={`btn back${small ? ' small' : ''}`} onClick={go}><svg viewBox="0 0 12 20" width="9" height="15" aria-hidden="true"><path d="M10 3 3 10l7 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" /></svg>{to}</button>
/** The first row of a page: back on the left, anything else on the right */
export const TopRow = ({ to, go, children }: { to?: string; go?: () => void; children?: ComponentChildren }) => <div class="toprow"><Back to={to} go={go} />{children && <div>{children}</div>}</div>
