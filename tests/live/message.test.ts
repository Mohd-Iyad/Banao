import { describe, expect, it } from 'vitest'
import { chatLink, FIRST, fill, mailLink } from '../../src/live/message'

const f = { name: 'Asha & $1 {link}', workshop: 'Robotics day', link: 'https://x.y/certificate.html#ABC', date: '1 March 2027' }
describe('the message with a certificate', () => {
  it('fills in every student, and never loses the link', () => {
    const t = fill(FIRST, f); expect(t).toContain('Hello Asha & $1 {link},'); expect(t).toContain('You finished Robotics day'); expect(t).toContain(f.link); expect(t).toContain('before 1 March 2027')
    expect(fill('Hi {name}  \n', { ...f, name: 'Ravi' })).toBe(`Hi Ravi\n\n${f.link}`)
  })
  it('keeps odd characters inside the text of the link', () => {
    const m = new URL(mailLink('a@b.in', 'You & me?', 'a\nb & c=d#e')); expect(m.pathname).toBe('a@b.in'); expect(m.searchParams.get('subject')).toBe('You & me?'); expect(m.searchParams.get('body')).toBe('a\r\nb & c=d#e')
    const c = new URL(chatLink('+91 98765 43210', f.link)); expect(c.pathname).toBe('/919876543210'); expect(c.searchParams.get('text')).toBe(f.link)
  })
})
