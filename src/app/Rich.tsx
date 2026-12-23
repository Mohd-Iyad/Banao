/** Lesson text: **bold** and `code`, nothing else */
export function Rich({ children }: { children: string }) {
  return <>{children.split(/(\*\*[^*]+\*\*|`[^`]+`)/).map((s, i) => s.startsWith('**') && s.length > 4 ? <b key={i}>{s.slice(2, -2)}</b> : s.startsWith('`') && s.length > 2 ? <code key={i}>{s.slice(1, -1)}</code> : s)}</>
}
/** Blank lines start a new paragraph */
export const Text = ({ children }: { children: string }) => <>{children.split(/\n\s*\n/).map((p, i) => <p key={i}><Rich>{p}</Rich></p>)}</>
