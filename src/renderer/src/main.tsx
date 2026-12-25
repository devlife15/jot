import '@fontsource/plus-jakarta-sans/500.css'
import '@fontsource/plus-jakarta-sans/600.css'
import '@fontsource/plus-jakarta-sans/700.css'
import '@fontsource/plus-jakarta-sans/800.css'
import '@fontsource/inter/400.css'
import '@fontsource/inter/500.css'
import '@fontsource/inter/600.css'
import '@fontsource/inter/700.css'
import './styles/tokens.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { QuickCaptureModal } from './components/tasks/QuickCaptureModal'
import { initSoundEngine } from './utils/sound'

const isQuickCapture = window.location.hash === '#quick-capture'
if (isQuickCapture) {
  document.documentElement.classList.add('jot-quick-capture')
} else {
  initSoundEngine()
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>{isQuickCapture ? <QuickCaptureModal /> : <App />}</StrictMode>
)
