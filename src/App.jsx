import { useEffect } from 'react'
import { Analytics } from '@vercel/analytics/react'
import { SpeedInsights } from '@vercel/speed-insights/react'
import { configManquante } from './lib/supabase'
import Shop from './pages/Shop'
import Dashboard from './pages/Dashboard'
import Vercel from './pages/Vercel'
import { suivre } from './lib/suivi'

// =============================================================
//  Routage ULTRA-SIMPLE (pas de librairie de routing).
//  On regarde juste l'adresse de la page :
//   - /dashboard  -> le monitoring
//   - /vercel     -> les coulisses Vercel (déploiements, logs)
//   - tout le reste -> la boutique
// =============================================================
// On accepte /Dashboard, /dashboard/ ... mais pas /n-importe-quoi
const chemin = window.location.pathname.toLowerCase().replace(/\/+$/, '') || '/'
const PAGES = ['/', '/dashboard', '/vercel']

export default function App() {
  // Chaque page ouverte = un événement "visite" (visible en direct sur /dashboard)
  useEffect(() => { suivre('visite') }, [])

  // Adresse inconnue : une vraie page "introuvable" au lieu de la boutique
  if (!PAGES.includes(chemin)) {
    return (
      <div style={{ maxWidth: 600, margin: '80px auto', padding: 24, fontFamily: 'system-ui' }}>
        <h1>🐾 Page introuvable</h1>
        <p>Cette adresse n'existe pas sur VitaPet.</p>
        <p><a href="/">← Retour à la boutique</a> · <a href="/dashboard">Dashboard</a></p>
      </div>
    )
  }

  // La page /vercel n'a pas besoin de Supabase : on l'affiche avant le garde-fou
  if (chemin === '/vercel') {
    return (
      <>
        <Vercel />
        <Analytics />
        <SpeedInsights />
      </>
    )
  }

  // GARDE-FOU : si les variables Supabase manquent, on affiche
  // un message clair au lieu d'un écran blanc qui fait paniquer.
  if (configManquante) {
    return (
      <div style={{ maxWidth: 600, margin: '80px auto', padding: 24, fontFamily: 'system-ui' }}>
        <h1>⚠️ Configuration manquante</h1>
        <p>Les variables d'environnement Supabase ne sont pas définies.</p>
        <p>Sur <strong>Vercel</strong> : Settings → Environment Variables, ajoute :</p>
        <pre style={{ background: '#f3f4f6', padding: 16, borderRadius: 8 }}>
VITE_SUPABASE_URL=...
VITE_SUPABASE_PUBLISHABLE_KEY=...</pre>
        <p>Puis redéploie le projet. (En local : crée un fichier <code>.env</code>.)</p>
      </div>
    )
  }

  const estDashboard = chemin === '/dashboard'
  return (
    <>
      {estDashboard ? <Dashboard /> : <Shop />}
      <Analytics />
      <SpeedInsights />
    </>
  )
}
