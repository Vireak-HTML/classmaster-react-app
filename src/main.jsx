import '@fontsource-variable/roboto'
import './index.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { restore } from '@/api/session'
import { App } from './app'

void restore()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
