import { render } from 'preact'
import { App } from './app/App'
import './styles/fonts.css'
import './styles/tokens.css'
import './styles/app.css'
import './styles/lessons.css'
import './styles/look.css'

const root = document.getElementById('root')!
root.replaceChildren(); render(<App />, root)
