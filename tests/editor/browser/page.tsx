// Only the drawer and the canvas, for run.mjs
import { render } from 'preact'
import '../../../src/styles/tokens.css'
import * as bridge from '../../../src/app/bridge'
import * as store from '../../../src/app/store'
import Canvas from '../../../src/editor/Canvas'
import { PartsDrawer } from '../../../src/editor/PartsDrawer'
import * as state from '../../../src/editor/state'

Object.assign(window, { store, bridge, state })
store.screen.value = 'bench'
render(<><aside><PartsDrawer /></aside><main><Canvas /></main></>, document.getElementById('app')!)
