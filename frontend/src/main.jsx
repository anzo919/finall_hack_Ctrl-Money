import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { applyDocumentLanguage, lang } from './lib/i18n'
import { startDomTranslation } from './lib/i18n/domTranslator'

applyDocumentLanguage()
if (lang === 'tn') startDomTranslation()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
