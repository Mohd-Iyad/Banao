import { Logo } from '../app/Logo'
import { PartPic } from '../app/PartPic'
import type { Paper } from '../../server/classes'
import { useState } from 'preact/hooks'
import type { Lesson } from '../lessons/types'
import './organise.css'

/** One A4 page on its side. Without a name there is a line to write on. */
export function Certificate({ name, title, lessons, date }: { name: string; title: string; lessons: Lesson[]; date: string }) {
  const n = lessons.filter(l => l.kind === 'lesson').length, c = lessons.length - n
  const count = [n && `${n} lesson${n === 1 ? '' : 's'}`, c && `${c} challenge${c === 1 ? '' : 's'}`].filter(Boolean).join(' and ')
  const used = [...new Set(lessons.flatMap(l => l.shows))].slice(0, 7)
  return <article class="cert" aria-label={`Certificate${name ? ` for ${name}` : ''}`}>
    {/* The frame is one wire. It lights the LED it ends in. */}
    <svg class="cert-wire" viewBox="0 0 1188 840" aria-hidden="true" fill="none">
      {[['#141A2C', 12], ['#2A4BA0', 7]].map(([color, w]) => <path key={color} d="M572 802H76A40 40 0 0 1 36 762V78A40 40 0 0 1 76 38H1112A40 40 0 0 1 1152 78V762A40 40 0 0 1 1112 802H616" stroke={color as string} stroke-width={w as number} />)}
      <path d="M552 802h26M610 802h26" stroke="#141A2C" stroke-width="18" />
    </svg>
    <span class="cert-led" aria-hidden="true"><PartPic type="led" /></span>
    <Logo />
    <h2>Certificate</h2>
    <p class="cert-to">This is to say that</p>
    <p class="cert-name" style={{ fontSize: `${Math.min(5.4, 118 / Math.max(1, name.length))}cqw` }}>{name || '\u00A0'}</p>
    <p class="cert-did">built circuits, wrote code and finished {title ? <b>{title}</b> : <b>the first lessons in electronics and code</b>}</p>
    <p class="cert-list">{count}: {lessons.map(l => l.title).join(', ')}.</p>
    <div class="cert-parts" aria-hidden="true">{used.map(t => <PartPic key={t} type={t} />)}</div>
    <div class="cert-sign"><p><span>{date}</span>Date</p><p><span />Teacher or organiser</p></div>
  </article>
}
/** The organiser's own picture with the name on it. A long name gets smaller, so that it stays on the paper. */
export function OwnCertificate({ name, paper, whole }: { name: string; paper: Paper; whole?: boolean }) {
  const [ratio, setRatio] = useState(1.414), size = Math.min(paper.size, 1.9 * Math.min(paper.x, 100 - paper.x) / (.56 * Math.max(1, name.length)))
  return <article class={`cert own${ratio < 1 ? ' tall' : ''}`} style={{ '--r': ratio }} aria-label={`Certificate for ${name}`}><img src={paper.src} alt="" draggable={false} onLoad={e => { const i = e.currentTarget; setRatio(i.naturalWidth / i.naturalHeight || 1.414) }} />
    {!whole && <p style={{ left: `${paper.x}%`, top: `${paper.y}%`, color: paper.color, fontSize: `${size}cqw` }}>{name}</p>}</article>
}
/** A whole certificate that the organiser made for one student */
export const WholeCertificate = ({ name, src }: { name: string; src: string }) => <OwnCertificate name={name} paper={{ src, x: 50, y: 50, size: 5, color: '#141A2C' }} whole />
export const longDate = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
export const today = () => longDate(new Date())
