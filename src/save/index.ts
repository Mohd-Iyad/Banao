// Loaded before the page opens, so that work from before a reload is recognised
import { watchDrops } from './actions'
import { startOffline } from './offline'
import { startSaving } from './store'

startSaving(); watchDrops(); void startOffline()
