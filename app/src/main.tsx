import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { AuthProvider } from './contexts/AuthContext'

// Quando um novo deploy na Vercel substitui os hashes dos chunks lazy-loaded enquanto
// uma aba antiga está aberta, o Vite dispara `vite:preloadError`. Recarrega uma única vez
// para baixar o index.html atualizado em vez de exibir "Failed to fetch dynamically imported module".
window.addEventListener('vite:preloadError', (event) => {
  const key = 'hf_chunk_reload_at'
  const last = Number(sessionStorage.getItem(key) || '0')
  if (Date.now() - last > 10_000) {
    event.preventDefault()
    sessionStorage.setItem(key, String(Date.now()))
    window.location.reload()
  }
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <App />
    </AuthProvider>
  </StrictMode>,
)
