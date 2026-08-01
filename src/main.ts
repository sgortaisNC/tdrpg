import { App } from './app/App'
import './style.css'

const host = document.getElementById('app')
if (!host) throw new Error('Conteneur #app introuvable')

const app = new App(host)
app.init().catch((error: unknown) => {
  console.error(error)
  host.innerHTML =
    '<div class="fatal">Impossible de démarrer le rendu. Essaie de recharger la page.</div>'
})
