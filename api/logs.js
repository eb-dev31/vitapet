// =============================================================
//  FONCTION SERVEUR : /api/logs
//  Lit les derniers LOGS de ton site chez Vercel (les mêmes que
//  l'onglet Logs du tableau Vercel) et les renvoie à la page /vercel.
//
//  Comme /api/deploiements, elle utilise la clé secrète VERCEL_TOKEN,
//  qui reste chez Vercel.
//
//  Vercel envoie les logs "au fil de l'eau" (un flux qui ne s'arrête
//  pas). On écoute ce flux 4 secondes, puis on renvoie ce qu'on a reçu.
//  La page rappelle cette fonction toutes les 5 secondes : c'est ce
//  qui donne l'effet "en direct".
// =============================================================
import { trouverDeploiements } from './deploiements.js'

const API = 'https://api.vercel.com'
const ECOUTE_MS = 4000

// Le flux arrive en "NDJSON" : un objet JSON par ligne
async function lireFlux(rep) {
  const lignes = []
  const lecteur = rep.body.getReader()
  const decodeur = new TextDecoder()
  let reste = ''
  const fin = Date.now() + ECOUTE_MS
  try {
    while (Date.now() < fin) {
      const attente = new Promise((r) => setTimeout(() => r({ done: true, delai: true }), fin - Date.now()))
      const { value, done, delai } = await Promise.race([lecteur.read(), attente])
      if (delai || done) break
      reste += decodeur.decode(value, { stream: true })
      const morceaux = reste.split('\n')
      reste = morceaux.pop()
      for (const m of morceaux) {
        if (!m.trim()) continue
        try { lignes.push(JSON.parse(m)) } catch { /* ligne incomplète : on ignore */ }
      }
    }
  } catch {
    // Flux coupé (délai dépassé) : on garde ce qu'on a déjà reçu
  } finally {
    lecteur.cancel().catch(() => {})
  }
  return lignes
}

// Garde seulement ce qui est utile à la page
function simplifier(l) {
  return {
    id: l.rowId || `${l.timestampInMs}-${Math.random()}`,
    quand: l.timestampInMs || null,
    niveau: l.level || 'info', // info, warning, error
    methode: l.requestMethod || null,
    chemin: l.requestPath || null,
    statut: l.responseStatusCode || null,
    message: (l.message || '').slice(0, 300),
  }
}

export async function GET() {
  const token = process.env.VERCEL_TOKEN
  const projectId = process.env.VERCEL_PROJECT_ID
  if (!token) return Response.json({ configManquante: 'VERCEL_TOKEN' })
  if (!projectId) return Response.json({ configManquante: 'VERCEL_PROJECT_ID' })

  try {
    // 1) Quel déploiement écouter ? Celui qui sert cette page.
    const resultat = await trouverDeploiements(token, projectId)
    if (!resultat.ok) {
      return Response.json(
        { erreur: `L'API Vercel a refusé la demande (code ${resultat.status}). Vérifie ton token.` },
        { status: 502 },
      )
    }
    const env = process.env.VERCEL_ENV === 'production' ? 'production' : null
    const cible =
      resultat.deployments.find((d) => d.uid === process.env.VERCEL_DEPLOYMENT_ID) ||
      resultat.deployments.find((d) => d.readyState === 'READY' && (d.target || null) === env) ||
      resultat.deployments[0]
    if (!cible) return Response.json({ logs: [] })

    // 2) On écoute le flux de logs de ce déploiement.
    // L'API Vercel peut garder la connexion ouverte sans rien envoyer :
    // on coupe tout au bout de ECOUTE_MS + 2 s pour toujours répondre à la page.
    const params = new URLSearchParams()
    if (resultat.teamId) params.set('teamId', resultat.teamId)
    const coupure = new AbortController()
    const minuteur = setTimeout(() => coupure.abort(), ECOUTE_MS + 2000)
    let rep
    try {
      rep = await fetch(
        `${API}/v1/projects/${projectId}/deployments/${cible.uid}/runtime-logs?${params}`,
        { headers: { Authorization: `Bearer ${token}` }, signal: coupure.signal },
      )
    } catch (e) {
      clearTimeout(minuteur)
      if (e.name === 'AbortError') return Response.json({ deploiement: cible.url, logs: [] })
      throw e
    }
    if (!rep.ok) {
      return Response.json(
        { erreur: `L'API Vercel a refusé les logs (code ${rep.status}).` },
        { status: 502 },
      )
    }
    const logs = (await lireFlux(rep)).map(simplifier)
    console.log(`[logs] ${logs.length} ligne(s) reçue(s) du flux Vercel`)
    clearTimeout(minuteur)
    logs.sort((a, b) => (b.quand || 0) - (a.quand || 0))
    return Response.json({ deploiement: cible.url, logs: logs.slice(0, 50) })
  } catch (e) {
    console.error('[logs] Erreur inattendue :', e)
    return Response.json({ erreur: 'Impossible de lire les logs Vercel.' }, { status: 500 })
  }
}
