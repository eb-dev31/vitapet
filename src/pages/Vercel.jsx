import { useEffect, useState } from 'react'
import { suivre } from '../lib/suivi'

// =============================================================
//  PAGE "COULISSES VERCEL" (route "/vercel")
//  Le niveau 3 du monitoring, rapatrié DANS ton site :
//   - la carte d'identité de la version en ligne
//   - tes 5 derniers déploiements (lus via l'API Vercel)
//   - un bouton pour provoquer une erreur (exercice Logs)
//   - des raccourcis vers les onglets du tableau Vercel
//
//  La page ne parle JAMAIS directement à Vercel : elle demande à
//  /api/deploiements (qui tourne chez Vercel et garde la clé secrète).
// =============================================================

const ETATS = {
  READY: { texte: 'En ligne', icone: '✅', couleur: '#16a34a' },
  ERROR: { texte: 'Erreur', icone: '❌', couleur: '#dc2626' },
  BUILDING: { texte: 'Construction…', icone: '🔨', couleur: '#d97706' },
  INITIALIZING: { texte: 'Démarrage…', icone: '⏳', couleur: '#d97706' },
  QUEUED: { texte: 'En attente', icone: '⏳', couleur: '#6b7280' },
  CANCELED: { texte: 'Annulé', icone: '⏹️', couleur: '#6b7280' },
}

const ONGLETS = [
  { nom: 'Deployments', chemin: '/deployments', icone: '🚀', sert: 'historique, rollback' },
  { nom: 'Analytics', chemin: '/analytics', icone: '👥', sert: 'visiteurs, pages, pays' },
  { nom: 'Speed Insights', chemin: '/speed-insights', icone: '⚡', sert: 'vitesse ressentie' },
  { nom: 'Logs', chemin: '/logs', icone: '📜', sert: 'erreurs, appels /api' },
  { nom: 'Observability', chemin: '/observability', icone: '🔭', sert: 'santé des fonctions' },
  { nom: 'Firewall', chemin: '/firewall', icone: '🛡️', sert: 'blocages, robots' },
]

function depuis(ms) {
  if (!ms) return '—'
  const min = Math.round((Date.now() - Number(ms)) / 60000)
  if (min < 1) return "à l'instant"
  if (min < 60) return `il y a ${min} min`
  const h = Math.round(min / 60)
  if (h < 24) return `il y a ${h} h`
  return `il y a ${Math.round(h / 24)} j`
}

function duree(debut, fin) {
  if (!debut || !fin) return '—'
  return `${Math.round((Number(fin) - Number(debut)) / 1000)} s`
}

export default function Vercel() {
  const [donnees, setDonnees] = useState(null)
  const [chargement, setChargement] = useState(true)
  const [erreurTest, setErreurTest] = useState(null)
  const [journal, setJournal] = useState(null)

  // Journal en direct : on redemande les logs toutes les 5 secondes
  useEffect(() => {
    let actif = true
    async function lire() {
      try {
        const rep = await fetch('/api/logs')
        const data = await rep.json()
        if (actif) setJournal(data)
      } catch {
        if (actif) setJournal({ erreur: 'La fonction /api/logs ne répond pas.' })
      }
    }
    lire()
    const minuteur = setInterval(lire, 5000)
    return () => { actif = false; clearInterval(minuteur) }
  }, [])

  async function charger() {
    setChargement(true)
    try {
      const rep = await fetch('/api/deploiements')
      setDonnees(await rep.json())
    } catch {
      setDonnees({ erreur: 'La fonction /api/deploiements ne répond pas.' })
    }
    setChargement(false)
  }

  useEffect(() => { charger() }, [])

  async function provoquerErreur() {
    setErreurTest({ enCours: true })
    try {
      const rep = await fetch('/api/test-erreur')
      const data = await rep.json()
      setErreurTest({ ...data, status: rep.status })
      suivre('erreur', `Erreur volontaire n°${data.numero}`)
    } catch {
      setErreurTest({ status: 'réseau' })
    }
  }

  const ici = donnees?.ici
  const base = donnees?.tableauVercel

  const Section = ({ children }) => (
    <h2 style={{ marginTop: 32, borderBottom: '2px solid #111827', paddingBottom: 4 }}>{children}</h2>
  )
  const Info = ({ titre, valeur }) => (
    <div style={{ border: '1px solid #e5e7eb', borderRadius: 12, padding: 12, flex: '1 1 160px' }}>
      <div style={{ color: '#666', fontSize: 13 }}>{titre}</div>
      <div style={{ fontSize: 18, fontWeight: 'bold', wordBreak: 'break-word' }}>{valeur || '—'}</div>
    </div>
  )

  return (
    <div style={{ maxWidth: 1000, margin: '0 auto', padding: 24 }}>
      <h1>🔺 Coulisses Vercel — VitaPet</h1>
      <p>
        <a href="/">← Boutique</a> · <a href="/dashboard">Dashboard</a>
      </p>
      <p style={{ color: '#666' }}>
        Ce que l'hébergeur sait de ton site : quelle version est en ligne, comment se
        sont passés les derniers déploiements, et où trouver le reste dans Vercel.
      </p>

      {/* ---------- 1. CETTE VERSION ---------- */}
      <Section>1️⃣ La version que tu regardes</Section>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <Info titre="Environnement" valeur={ici?.environnement} />
        <Info titre="Branche" valeur={ici?.branche} />
        <Info titre="Commit" valeur={ici?.commit} />
        <Info titre="Région du serveur" valeur={ici?.region} />
      </div>
      {ici?.message && (
        <p style={{ color: '#444' }}>💬 Message du commit : « {ici.message} »</p>
      )}

      {/* ---------- 2. DERNIERS DÉPLOIEMENTS ---------- */}
      <Section>2️⃣ Tes 5 derniers déploiements</Section>
      <button onClick={charger} disabled={chargement} style={bouton('#111827')}>
        {chargement ? '⏳ Lecture…' : '🔄 Actualiser'}
      </button>

      {donnees?.configManquante && <ConfigManquante variable={donnees.configManquante} />}

      {donnees?.erreur && (
        <p style={{ color: '#dc2626', fontWeight: 'bold' }}>❌ {donnees.erreur}</p>
      )}

      {donnees?.deploiements && (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: 12, fontSize: 14 }}>
            <thead>
              <tr style={{ textAlign: 'left', color: '#666' }}>
                <th style={cellule}>État</th>
                <th style={cellule}>Env.</th>
                <th style={cellule}>Commit</th>
                <th style={cellule}>Quand</th>
                <th style={cellule}>Build</th>
                <th style={cellule}></th>
              </tr>
            </thead>
            <tbody>
              {donnees.deploiements.map((d) => {
                const e = ETATS[d.etat] || { texte: d.etat, icone: '•', couleur: '#6b7280' }
                return (
                  <tr key={d.id} style={{ borderTop: '1px solid #e5e7eb' }}>
                    <td style={{ ...cellule, color: e.couleur, fontWeight: 'bold', whiteSpace: 'nowrap' }}>
                      {e.icone} {e.texte}
                    </td>
                    <td style={cellule}>{d.environnement === 'production' ? '🌍 Prod' : '🧪 Preview'}</td>
                    <td style={cellule}>
                      {d.message || '(sans message)'}
                      <div style={{ color: '#999', fontSize: 12 }}>
                        {d.branche} {d.commit && `· ${d.commit}`}
                      </div>
                    </td>
                    <td style={{ ...cellule, whiteSpace: 'nowrap' }}>{depuis(d.creeLe)}</td>
                    <td style={cellule}>{duree(d.creeLe, d.pretLe)}</td>
                    <td style={cellule}>
                      {d.inspecter && <a href={d.inspecter} target="_blank" rel="noreferrer">Voir ↗</a>}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {donnees.deploiements.length === 0 && <p>Aucun déploiement trouvé pour ce projet.</p>}
        </div>
      )}

      {/* ---------- 3. EXERCICE LOGS ---------- */}
      <Section>3️⃣ Casse, puis retrouve l'erreur</Section>
      <p>
        Ce bouton appelle une fonction qui plante <strong>exprès</strong>. Ensuite, va dans
        Vercel → <strong>Logs</strong> : tu dois y retrouver la ligne rouge avec le même numéro.
      </p>
      <button onClick={provoquerErreur} style={bouton('#dc2626')}>💥 Provoquer une erreur</button>
      {erreurTest?.enCours && <p>⏳ Envoi…</p>}
      {erreurTest?.numero && (
        <div style={encadre('#fef2f2', '#fca5a5')}>
          <strong>Erreur n°{erreurTest.numero}</strong> envoyée à {erreurTest.heure} (code {erreurTest.status}).
          <br />
          👉 Cherche « {erreurTest.numero} » dans l'onglet Logs.
          {base && <> <a href={`${base}/logs`} target="_blank" rel="noreferrer">Ouvrir les Logs ↗</a></>}
          <div style={{ color: '#991b1b', fontSize: 13, marginTop: 6 }}>
            ⚠️ Offre gratuite : les logs ne sont gardés qu'1 heure.
          </div>
        </div>
      )}
      {erreurTest?.status === 'réseau' && (
        <p style={{ color: '#dc2626' }}>❌ La fonction /api/test-erreur ne répond pas.</p>
      )}

      {/* ---------- JOURNAL EN DIRECT ---------- */}
      <Section>📡 Journal en direct (logs Vercel)</Section>
      <p style={{ color: '#666' }}>
        Les mêmes lignes que l'onglet <strong>Logs</strong> de Vercel, relues toutes les 5 secondes.
        Clique sur « Provoquer une erreur » : ta ligne rouge arrive ici.
      </p>
      {!journal && <p>⏳ Lecture…</p>}
      {journal?.configManquante && (
        <p style={{ color: '#92400e' }}>⚠️ Il faut la clé <code>VERCEL_TOKEN</code> (voir étape 2️⃣).</p>
      )}
      {journal?.erreur && <p style={{ color: '#dc2626', fontWeight: 'bold' }}>❌ {journal.erreur}</p>}
      {journal?.logs && journal.logs.length === 0 && (
        <p style={{ color: '#666' }}>Rien pour l'instant. Provoque une erreur pour voir une ligne arriver.</p>
      )}
      {journal?.logs?.length > 0 && (
        <div style={{ fontFamily: 'ui-monospace, monospace', fontSize: 13, border: '1px solid #e5e7eb', borderRadius: 12, maxHeight: 360, overflowY: 'auto' }}>
          {journal.logs.map((l) => (
            <div key={l.id} style={{
              padding: '6px 10px', borderBottom: '1px solid #f3f4f6',
              background: l.niveau === 'error' ? '#fef2f2' : l.niveau === 'warning' ? '#fffbeb' : 'white',
            }}>
              <span style={{ color: '#6b7280' }}>
                {l.quand ? new Date(l.quand).toLocaleTimeString('fr-FR') : '—'}
              </span>
              {' '}{l.niveau === 'error' ? '🔴' : l.niveau === 'warning' ? '🟠' : '⚪'}
              {l.methode && <> <strong>{l.methode}</strong> {l.chemin}</>}
              {l.statut && <> → {l.statut}</>}
              {l.message && <div style={{ color: '#374151', whiteSpace: 'pre-wrap' }}>{l.message}</div>}
            </div>
          ))}
        </div>
      )}

      {/* ---------- 4. RACCOURCIS ---------- */}
      <Section>4️⃣ Les onglets de ton tableau Vercel</Section>
      {!base && (
        <p style={{ color: '#666' }}>
          Les liens apparaîtront quand la liste des déploiements sera lue (étape 2️⃣).
        </p>
      )}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 12 }}>
        {ONGLETS.map((o) => {
          const contenu = (
            <>
              <div style={{ fontSize: 24 }}>{o.icone}</div>
              <div style={{ fontWeight: 'bold' }}>{o.nom}</div>
              <div style={{ color: '#666', fontSize: 13 }}>{o.sert}</div>
            </>
          )
          const style = {
            border: '1px solid #e5e7eb', borderRadius: 12, padding: 12,
            textDecoration: 'none', color: 'inherit', opacity: base ? 1 : 0.5,
          }
          return base
            ? <a key={o.nom} href={`${base}${o.chemin}`} target="_blank" rel="noreferrer" style={style}>{contenu}</a>
            : <div key={o.nom} style={style}>{contenu}</div>
        })}
      </div>

      {/* ---------- 5. COMMENT ÇA MARCHE ---------- */}
      <Section>🔐 Comment cette page obtient ces infos</Section>
      <div style={encadre('#f9fafb', '#e5e7eb')}>
        <code>Ton navigateur</code> → demande <code>/api/deploiements</code> →
        {' '}<code>fonction chez Vercel</code> (elle seule connaît <code>VERCEL_TOKEN</code>) →
        {' '}<code>API Vercel</code> → la réponse revient, <strong>sans la clé</strong>.
        <p style={{ marginBottom: 0, color: '#555' }}>
          C'est pour ça que la variable s'appelle <code>VERCEL_TOKEN</code> et pas
          {' '}<code>VITE_VERCEL_TOKEN</code> : tout ce qui commence par <code>VITE_</code> est
          envoyé aux visiteurs.
        </p>
      </div>
    </div>
  )
}

function ConfigManquante({ variable }) {
  if (variable === 'VERCEL_PROJECT_ID') {
    return (
      <div style={encadre('#fffbeb', '#f59e0b')}>
        ℹ️ Tu es en <strong>local</strong> : la liste des déploiements ne s'affiche qu'une fois le
        site en ligne sur Vercel (c'est Vercel qui fournit l'identifiant du projet).
      </div>
    )
  }
  return (
    <div style={encadre('#fffbeb', '#f59e0b')}>
      <strong>⚠️ Clé Vercel manquante</strong>
      <ol style={{ marginBottom: 0 }}>
        <li>vercel.com → ton avatar → <strong>Account Settings → Tokens</strong> → Create.</li>
        <li>Nom : <code>vitapet</code> · Scope : ton équipe · Expiration : 30 jours → Create → copie la clé.</li>
        <li>Ton projet → <strong>Settings → Environment Variables</strong> → nom <code>VERCEL_TOKEN</code>, valeur : la clé.</li>
        <li>Onglet <strong>Deployments</strong> → (…) sur le dernier → <strong>Redeploy</strong>.</li>
      </ol>
    </div>
  )
}

const cellule = { padding: '8px 6px', verticalAlign: 'top' }

function bouton(fond) {
  return {
    fontSize: 15, padding: '10px 16px', background: fond, color: 'white',
    border: 'none', borderRadius: 10, cursor: 'pointer', fontWeight: 'bold',
  }
}

function encadre(fond, bord) {
  return {
    background: fond, border: `1px solid ${bord}`, borderRadius: 12,
    padding: 16, marginTop: 12,
  }
}
