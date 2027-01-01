import { createRoot } from 'react-dom/client'
import { App } from './App'
import './styles.css'
import { Pet } from './desktop/Pet'
import { Quick } from './desktop/Quick'
import './desktop/surfaces.css'
import './vault.css'
import { initLanguage } from './i18n'

initLanguage()
const saved = localStorage.getItem('armory-theme')
document.documentElement.dataset.theme = saved === 'dark' ? 'dark' : 'light'
const role = window.armoryDesk?.role
if (role === 'pet' || role === 'quick') document.documentElement.dataset.surface = role
if (role === 'quick')
  document.documentElement.style.setProperty(
    '--quick-room',
    Math.max(220, screen.availHeight - 44) + 'px',
  )
if (role === 'pet' || role === 'quick') {
  document.title = (role === 'pet' ? 'Nox' : '快速投喂') + ' · Nox Vault'
  window.addEventListener('storage', (event) => {
    if (event.key === 'armory-theme')
      document.documentElement.dataset.theme = event.newValue === 'dark' ? 'dark' : 'light'
  })
}
createRoot(document.getElementById('root')!).render(
  role === 'pet' ? <Pet /> : role === 'quick' ? <Quick /> : <App />,
)
