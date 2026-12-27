/// <reference lib="webworker" />
// Runs the simulation away from the page. One worker runs the circuit on screen, another one does hidden checks.
import { PARTS } from '../parts'
import { check } from './check'
import { inspect } from './faults'
import type { FromWorker, Job, ToWorker } from './messages'
import { measure } from './ohms'
import { type Pace, createPace } from './pace'
import { fetchPage } from './net'
import { World } from './world'

let world: World | null = null, pace: Pace | null = null, run = 0, timer: ReturnType<typeof setTimeout> | undefined
const post = (m: FromWorker) => postMessage(m)
const keep = new Map<string, unknown>(); let table = -1, asked = 0, pages: Record<string, string> = {}
/** Comes back sooner than setTimeout, which waits at least 4 ms */
const soon = new MessageChannel(); let queued = false
soon.port1.onmessage = () => { queued = false; go() }

function go() {
  clearTimeout(timer); if (!pace) return
  try { const wait = pace.slice(); if (wait === null) { pace = null; return } if (wait > 0) timer = setTimeout(go, wait); else if (!queued) { queued = true; soon.port2.postMessage(0) } }
  catch (e) { pace = world = null; post({ failed: String(e), run }) }
}
const doJob = (j: Job) => j.do === 'check' ? check(j.project, j.program, j.check) : j.do === 'measure' ? measure(j.project, j.measure, j.controls) : inspect(j.project, PARTS)

onmessage = ({ data: m }: MessageEvent<ToWorker>) => {
  if (m.do === 'job') { try { post({ job: m.id, result: doJob(m.job) }) } catch (e) { post({ job: m.id, error: String(e) }) } return }
  if (m.do === 'pasted') { pages = m.pages; return }
  if (m.do === 'run') {
    run = m.id
    try {
      const id = m.id; if (m.table !== table) { keep.clear(); table = m.table }
      const mine = world = new World(m.project, m.program, {
        controls: m.controls, seed: m.seed, keep, chip: m.chip, others: m.others,
        talk: talk => post({ talk, run: id }), phone: phone => post({ phone, run: id }), socket: socket => post({ socket, run: id }),
        net(what, text) { if (what === 2) post({ page: text, run: id }); else { const n = ++asked, still = () => world === mine && n === asked; void fetchPage(text, self.location.protocol === 'https:', still, pages).then(r => { if (!still()) return; mine.page(r.code, r.body); if (r.shut) post({ shut: r.shut, run: id }) }) } },
      })
      if (m.look) world.lookAt(m.look)
      if (m.meter) world.ammeter(m.meter); if (m.scope) world.watchWith(m.scope); if (m.logic) world.recordWith(m.logic); if (m.probe) world.probeAt(m.probe)
      pace = createPace(world, !!m.program, m.speed, frame => post({ frame, run: id })); if (m.hidden) pace.hidden(true)
    } catch (e) { pace = world = null; post({ failed: String(e), run }) }
    return go()
  }
  if (!world || !pace) return
  switch (m.do) {
    case 'stop': pace = world = null; clearTimeout(timer); return
    case 'restart': world.reset(); break
    case 'next': pace.nextLine(); break
    case 'shown': pace.shown(); return
    case 'speed': pace.speed(m.speed); break
    case 'control': world.control(m.part, m.control, m.value); break
    case 'message': world.message(m.topic, m.text); break
    case 'phone': world.phone(m.what); break
    case 'socket': world.socket(m.what, m.id, m.text, m.port); break
    case 'visit': world.visit(m.text, m.type); break
    case 'serial': world.serial(m.text, m.board); break
    case 'look': world.lookAt(m.board); return
    case 'replace': world.replacePart(m.part); break
    case 'scope': world.watchWith(m.scope); break
    case 'logic': world.recordWith(m.logic); break
    case 'probe': world.probeAt(m.at); break
    case 'meter': world.ammeter(m.between); break
    case 'hidden': pace.hidden(m.hidden); break
  }
  go()
}
