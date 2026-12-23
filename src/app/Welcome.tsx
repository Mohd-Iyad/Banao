import { Logo } from './Logo'
import { PartPic } from './PartPic'
import { choose, type Who } from './place'

const WHO: [Who, string, string, string, string][] = [
  ['student', 'Student', 'I am learning at school or in a workshop', 'led', 'Start with the lessons'],
  ['beginner', 'Beginner', 'I am new to electronics', 'potentiometer', 'Start with the lessons'],
  ['advanced', 'Advanced', 'I already build circuits and write code', 'uno', 'Go to the workbench'],
]
export function Welcome() {
  return <main class="welcome">
    <Logo />
    <h1 tabIndex={-1}>Who is using Banao?</h1>
    <p>Click one to begin.</p>
    <div class="who">{WHO.map(([id, name, about, part, go]) => <button type="button" key={id} onClick={() => choose(id)}>
      <PartPic type={part} /><b>{name}</b><span>{about}</span><em>{go}</em>
    </button>)}</div>
    <p>You can switch later with Workshop and Advanced at the top of the page.</p>
  </main>
}
