// The message that goes with a certificate. The organiser's own mail program or WhatsApp sends it: Banao only fills it in.
import { KEEP_DAYS } from '../../server/classes'

export const FIRST = 'Hello {name},\n\nWell done! You finished {workshop}. Here is your certificate:\n{link}\n\nOpen it on a phone or a computer, and save it before {date}.'
export interface Facts { name: string; workshop: string; link: string; date: string }
/** The link is what the message is for, so it is added if the organiser took it out */
export function fill(text: string, f: Facts): string {
  const full = text.includes('{link}') ? text : `${text.trimEnd()}\n\n{link}`
  return full.replace(/\{(name|workshop|link|date)\}/g, (_, k: keyof Facts) => f[k])
}
export const mailLink = (to: string, subject: string, body: string) => `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body.replace(/\n/g, '\r\n'))}`
export const chatLink = (phone: string, body: string) => `https://wa.me/${phone.replace(/\D/g, '')}?text=${encodeURIComponent(body)}`
export const lastDay = (from: number) => new Date(from + KEEP_DAYS * 86_400_000).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
/** A page of its own: it opens on phones too */
export const certLink = (code: string) => `${new URL('certificate.html', location.href.split('#')[0]).href}#${code}`
