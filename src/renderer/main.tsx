import { createRoot } from 'react-dom/client'
import App from './App'
import { useStore } from './store'
import './styles.css'

const root = createRoot(document.getElementById('root')!)
root.render(<App />)

// Kick off load (settings, sessions, event subscription).
void useStore.getState().init()
