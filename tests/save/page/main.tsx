// The saving parts of Banao on a plain page, for the tests in this folder
import { render } from 'preact'
import { begin } from '../../../src/app/place'
import { canUndo, compiler, edit, project, run, saved, screen, setCode } from '../../../src/app/store'
import { Tip } from '../../../src/app/Tip'
import FileMenu from '../../../src/save/FileMenu'
import * as actions from '../../../src/save/actions'
import { EXAMPLES } from '../../../src/extras/examples'
import { toFile } from '../../../src/save/file'
import { pictureOf } from '../../../src/save/picture'
import * as store from '../../../src/save/store'
import '../../../src/styles/fonts.css'
import '../../../src/styles/tokens.css'
import '../../../src/styles/app.css'

compiler.value = { phase: 'ready' }
sessionStorage.getItem('banao.tab') || sessionStorage.setItem('banao.tab', JSON.stringify({ who: 'advanced', screen: 'bench', lesson: null, done: [], bench: null, lessons: {} }))
begin()
Object.assign(window, { V: import.meta.env.VITE_V, T: { actions, store, project, saved, run, screen, edit, setCode, canUndo, toFile, EXAMPLES, pictureOf } })
render(<><header><b style={{ flex: 1 }}>{project.value.meta.title}</b><span class="saved" id="status">{saved}</span><FileMenu /></header><textarea id="code" style={{ width: 400, height: 120 }} value={project.value.code[0].text} /><Tip /></>, document.getElementById('root')!)
