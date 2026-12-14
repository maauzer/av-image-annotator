import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import { demoProject } from './engine/model.ts'
import { lastSession } from './files/storage.ts'
import './styles.css'
import './dialogs.css'
import './responsive.css'

async function startup() {
  const initial = await lastSession().catch(() => null)
  createRoot(document.getElementById('root')!).render(
    <App start={initial ?? { doc: demoProject(), index: 0 }} />,
  )
}
void startup()

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker
      .register('./sw.js', { scope: './' })
      .catch((error) => console.warn('Offline support unavailable', error))
  })
}
