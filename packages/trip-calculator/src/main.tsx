import '@fontsource/fixel-text/400.css'
import '@fontsource/fixel-text/600.css'
import '@fontsource/fixel-text/700.css'
import '@fontsource/fira-sans-extra-condensed/600.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import './styles.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => void navigator.serviceWorker.register('./sw.js'))
}
