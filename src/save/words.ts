const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`
/** "just now", "5 minutes ago", "yesterday", "12 March" */
export function ago(time: number, now = Date.now()): string {
  const s = Math.max(0, (now - time) / 1000), day = (t: number) => new Date(t).setHours(0, 0, 0, 0), days = Math.round((day(now) - day(time)) / 86_400_000)
  if (s < 50) return 'just now'
  if (s < 3570) return `${plural(Math.max(1, Math.round(s / 60)), 'minute')} ago`
  if (days <= 0 || s < 6 * 3600) return `${plural(Math.max(1, Math.round(s / 3600)), 'hour')} ago`
  if (days === 1) return 'yesterday'
  if (days < 7) return `${days} days ago`
  const d = new Date(time); return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', ...(d.getFullYear() !== new Date(now).getFullYear() && { year: 'numeric' }) })
}
export const clock = (time: number) => new Date(time).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
export const megabytes = (bytes: number) => `${(bytes / 1e6).toFixed(1)} MB`
