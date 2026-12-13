import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './modern.css'
import './experience.css'
import './reference.css'
import App from './App'

document.documentElement.dataset.theme = localStorage.getItem('herdscan-theme') === 'dark' ? 'dark' : 'light'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
