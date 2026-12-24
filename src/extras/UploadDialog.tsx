// Put it on a real board: the program goes over the USB cable to an Uno or a Nano
import { useEffect } from 'preact/hooks'
import { goReal } from '../app/place'
import { code, compiler, faults, project, screen } from '../app/store'
import { boardType } from '../parts/boards'
import { Dialog } from '../save/Dialog'
import { canUpload } from '../usb/port.ts'
import { startUpload, stopUpload, type Upload, upload, uploading } from '../usb/upload.ts'
import { motorOnPin, wiresOnSerial } from './realBuild'

export const fitsUpload = () => { const b = boardType(project.value); return b === 'uno' || b === 'nano' }

function Going({ u }: { u: Upload }) {
  const c = compiler.value, load = u.phase === 'build' && c.phase === 'loading' && c.total ? c.loaded / c.total : null
  // Sending is the first half of the bar, reading it back the second half
  const part = u.phase === 'write' ? u.part / 2 : u.phase === 'check' ? .5 + u.part / 2 : load
  const say = u.phase === 'choose' ? 'Choose your board in the list of the browser, then click Connect.' : u.phase === 'build' ? load === null ? 'Building your code...' : 'Getting the compiler. This happens only once.'
    : u.phase === 'wake' ? 'Waking up the board...' : u.phase === 'write' ? 'Sending the program. Leave the cable in.' : 'Checking that every byte arrived...'
  return <div class="ex-busy">
    <p role="status">{say}</p>
    {part === null ? <span class="ex-dots" aria-hidden="true"><i /><i /><i /></span> : <div class="up-bar"><progress max={1} value={part} aria-label="Progress" /><span>{Math.floor(part * 100)}%</span></div>}
    {u.phase !== 'choose' && <button type="button" class="btn" onClick={stopUpload}>Stop</button>}
  </div>
}

function Ready() {
  const p = project.value, serial = wiresOnSerial(p), danger = motorOnPin(p) || faults.value.some(f => f.level === 'part')
  return <>
    {danger && <p class="ex-why">{motorOnPin(p) ? 'The motor is wired straight to a pin. On a real board that can damage the board. Repair it first.' : 'Banao found a danger in this circuit. Look at Problems and repair it before you build it for real.'}</p>}
    <ol class="up-steps">
      {serial && <li>Take the wires off pins <b>0</b> and <b>1</b>. The USB cable uses those pins too.</li>}
      <li>Plug your Arduino Uno or Nano into this computer with its USB cable.</li>
      <li>Click <b>Choose the board</b>. The browser shows a list: pick your board and click Connect.</li>
    </ol>
    <div class="ex-goal-acts"><button type="button" class="btn main" onClick={() => void startUpload()}>Choose the board</button></div>
    <p class="ex-small">The program that is on the board now is replaced. It goes only through the cable, not over the internet. This is new, and it has not been tried on a real board yet. If it does not work, use the Arduino IDE.</p>
  </>
}

export function UploadDialog({ close }: { close: () => void }) {
  const u = upload.value, fits = fitsUpload(), prints = /\bSerial\s*\.\s*begin\b/.test(code.value)
  // An old message is of no use the next time. An upload that is still busy goes on.
  useEffect(() => () => { if (!uploading()) upload.value = null }, [])
  const real = screen.value !== 'real' && <button type="button" class="btn" onClick={() => { close(); goReal() }}>Build it for real</button>
  return <Dialog title="Put it on a real board" close={close}><div class="up-body">
    {uploading() ? <Going u={u!} />
      : !canUpload() || !fits ? <>
        <p>{fits ? 'This browser cannot send a program to a board. Open Banao in Chrome or Edge on a computer.' : 'From here, Banao can put programs only on an Arduino Uno or Nano.'} You can also use the Arduino IDE: the page "Build it for real" shows every step.</p>
        {real && <div class="ex-goal-acts">{real}</div>}</>
      : u?.phase === 'done' ? <>
        <p class="save-good" role="status"><b>Your code is on the board, and it is running.</b></p>
        <p>It stays there without the computer too: the board only needs power. The button on the board starts it again.</p>
        {wiresOnSerial(project.value) && <p class="up-gap">You can put the wires back on pins 0 and 1. Pull the USB cable out before you do.</p>}
        {prints && <p class="up-gap">To read what the real board says, open the Serial Monitor of the Arduino IDE.</p>}
        <div class="ex-goal-acts"><button type="button" class="btn main" onClick={close}>Close</button><button type="button" class="btn" onClick={() => void startUpload()}>Upload again</button>{real}</div></>
      : u?.phase === 'failed' ? <>
        <div role="alert"><p class="ex-why">{u.say}</p>{u.half && <p class="up-gap">The board now has only a part of the program. That does no harm: upload again and it works.</p>}
          {u.help.length > 0 && <ul class="up-steps">{u.help.map(h => <li key={h}>{h}</li>)}</ul>}</div>
        <div class="ex-goal-acts"><button type="button" class="btn main" onClick={() => void startUpload()}>Try again</button>{u.all && <button type="button" class="btn" onClick={() => void startUpload(true)}>Show every port</button>}</div></>
      : <Ready />}
  </div></Dialog>
}
