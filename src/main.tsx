import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/barlow/latin-400.css'
import '@fontsource/barlow/latin-500.css'
import '@fontsource/barlow/latin-600.css'
import './app/styles.css'
import { App } from './app/App.tsx'
import { loadProjects } from './storage/projects.ts'

// When the storage can't be read, nothing is saved either. That could overwrite work the app can't see.
const saved = await loadProjects().catch(() => null)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App saved={saved} />
  </StrictMode>,
)
