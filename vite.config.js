import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// -------------------------------------------------------------
//  En ligne, Vercel exécute lui-même les fichiers du dossier /api.
//  En local (npm run dev), Vite ne sait pas le faire : ce petit
//  plugin s'en charge, pour pouvoir tester /api/... sur ton ordi.
// -------------------------------------------------------------
function fonctionsApiEnLocal() {
  return {
    name: 'fonctions-api-en-local',
    configureServer(server) {
      // Rend les variables du fichier .env (même sans VITE_) visibles par /api
      Object.assign(process.env, loadEnv('development', process.cwd(), ''))

      server.middlewares.use(async (req, res, next) => {
        const chemin = req.url.split('?')[0]
        if (!/^\/api\/[\w-]+$/.test(chemin)) return next()
        try {
          const module = await server.ssrLoadModule(`${chemin}.js`)
          if (typeof module.GET !== 'function') return next()
          const reponse = await module.GET(new Request(`http://localhost${req.url}`))
          res.statusCode = reponse.status
          res.setHeader('Content-Type', reponse.headers.get('content-type') || 'application/json')
          res.end(await reponse.text())
        } catch (e) {
          console.error(e)
          res.statusCode = 500
          res.end(JSON.stringify({ erreur: String(e) }))
        }
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), fonctionsApiEnLocal()],
})
