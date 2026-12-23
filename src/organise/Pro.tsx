// What Banao Pro will be, shown with a small picture of the real class page
const ROWS = [['Asha', 3, 'Finished', 'done'], ['Kabir', 2, 'Working', ''], ['Meera', 1, 'Needs help', 'help']] as const
const TELL = 'mailto:mohdiyad26@gmail.com?subject=' + encodeURIComponent('Tell me when Banao Pro is ready') + '&body=' + encodeURIComponent('Hello Mohd Iyad,\n\nplease tell me when Banao Pro is ready.\n\nI teach (school, club or group): \nAbout how many students: \n')
export function Pro() {
  return <section class="pro" aria-labelledby="pro-name">
    <p class="pro-top"><b id="pro-name">Banao Pro</b><span>Coming soon</span></p>
    <h3>See who needs you, before they raise a hand</h3>
    <figure><div aria-hidden="true">{ROWS.map(([name, n, say, state]) => <p key={name} class={state}><b>{name}</b><span>{[0, 1, 2].map(i => <i key={i} class={i < n ? 'on' : ''} />)}</span><em>{say}</em></p>)}</div>
      <figcaption>The live class page, with an example class</figcaption></figure>
    <ul><li>Your own organiser code, to use whenever you teach</li><li>One link for the whole class. Students need no account</li><li>The plan for the day, answers and certificates, ready to print</li></ul>
    <a class="btn" href={TELL}>Tell me when it is ready</a>
    <small>Not released yet. The button opens an email to mohdiyad26@gmail.com.</small>
  </section>
}
