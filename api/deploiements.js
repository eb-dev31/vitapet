// =============================================================
//  FONCTION SERVEUR : /api/deploiements
//  Elle tourne CHEZ VERCEL (pas dans le navigateur du visiteur).
//
//  Pourquoi côté serveur ? Parce qu'elle utilise une CLÉ SECRÈTE
//  (VERCEL_TOKEN). Si on la mettait dans le code de la page, n'importe
//  quel visiteur pourrait la lire et piloter ton compte Vercel.
//  Ici, la clé reste chez Vercel : le navigateur ne reçoit que le résultat.
//
//  ⚠️ Le nom de la variable NE commence PAS par VITE_ :
//     tout ce qui commence par VITE_ est envoyé au navigateur.
// =============================================================

const API = 'https://api.vercel.com'

// Demande la liste des 5 derniers déploiements à l'API Vercel
async function lireDeploiements(token, projectId, teamId) {
  const params = new URLSearchParams({ projectId, limit: '5' })
  if (teamId) params.set('teamId', teamId)
  const rep = await fetch(`${API}/v7/deployments?${params}`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!rep.ok) return { ok: false, status: rep.status }
  const data = await rep.json()
  return { ok: true, deployments: data.deployments || [], teamId }
}

// Sur les comptes récents, le projet appartient à une "équipe" (team).
// Si la 1re demande ne trouve rien, on essaie chaque équipe du compte.
// -> l'apprenant n'a PAS à chercher son identifiant d'équipe.
export async function trouverDeploiements(token, projectId) {
  const direct = await lireDeploiements(token, projectId, process.env.VERCEL_TEAM_ID)
  if (direct.ok && direct.deployments.length) return direct
  // 401 = clé invalide : inutile d'insister.
  // 403 = la clé ne voit pas ce projet SANS équipe : on essaie les équipes.
  if (direct.status === 401) return direct

  const rep = await fetch(`${API}/v2/teams?limit=20`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!rep.ok) return direct
  const { teams = [] } = await rep.json()
  for (const team of teams) {
    const essai = await lireDeploiements(token, projectId, team.id)
    if (essai.ok && essai.deployments.length) return essai
  }
  return direct
}

// Garde seulement ce qui est utile à la page (et rien de sensible)
function simplifier(d) {
  const meta = d.meta || {}
  return {
    id: d.uid,
    etat: d.readyState || d.state, // READY, ERROR, BUILDING, QUEUED, CANCELED
    environnement: d.target || 'preview', // production ou preview
    branche: meta.githubCommitRef || null,
    message: meta.githubCommitMessage || null,
    commit: (meta.githubCommitSha || '').slice(0, 7) || null,
    creeLe: d.createdAt || d.created,
    pretLe: d.ready || null,
    url: d.url ? `https://${d.url}` : null,
    inspecter: d.inspectorUrl || null,
  }
}

export async function GET() {
  // Carte d'identité du déploiement qui sert CETTE page.
  // Vercel remplit ces variables tout seul : aucune clé nécessaire.
  const ici = {
    environnement: process.env.VERCEL_ENV || 'local',
    region: process.env.VERCEL_REGION || null,
    branche: process.env.VERCEL_GIT_COMMIT_REF || null,
    commit: (process.env.VERCEL_GIT_COMMIT_SHA || '').slice(0, 7) || null,
    message: process.env.VERCEL_GIT_COMMIT_MESSAGE || null,
  }

  const token = process.env.VERCEL_TOKEN
  const projectId = process.env.VERCEL_PROJECT_ID

  if (!token) {
    console.warn('[deploiements] VERCEL_TOKEN absent : ajoute-le dans Settings → Environment Variables')
    return Response.json({ ici, configManquante: 'VERCEL_TOKEN' })
  }
  if (!projectId) {
    // Arrive en local : VERCEL_PROJECT_ID n'existe que chez Vercel
    return Response.json({ ici, configManquante: 'VERCEL_PROJECT_ID' })
  }

  try {
    const resultat = await trouverDeploiements(token, projectId)
    if (!resultat.ok) {
      console.error(`[deploiements] L'API Vercel a répondu ${resultat.status}`)
      return Response.json(
        { ici, erreur: resultat.status === 403
          ? "L'API Vercel a refusé la demande (code 403) : ta clé n'a pas accès à l'équipe de ce projet. Recrée-la avec le bon Scope (l'équipe qui contient le projet)."
          : `L'API Vercel a refusé la demande (code ${resultat.status}). Vérifie ton token.` },
        { status: 502 },
      )
    }

    const deploiements = resultat.deployments.map(simplifier)

    // Adresse de base du projet dans le tableau Vercel, déduite du lien
    // "inspecter" (https://vercel.com/<equipe>/<projet>/<id>)
    let tableauVercel = null
    const lien = deploiements.find((d) => d.inspecter)?.inspecter
    if (lien) {
      const [equipe, projet] = new URL(lien).pathname.split('/').filter(Boolean)
      if (equipe && projet) tableauVercel = `https://vercel.com/${equipe}/${projet}`
    }

    console.log(`[deploiements] ${deploiements.length} déploiements lus`)
    return Response.json({ ici, deploiements, tableauVercel })
  } catch (e) {
    console.error('[deploiements] Erreur inattendue :', e)
    return Response.json({ ici, erreur: 'Impossible de joindre l’API Vercel.' }, { status: 500 })
  }
}
