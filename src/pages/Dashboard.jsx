import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useGenerateurAuto } from '../hooks/useGenerateurAuto'
import {
  LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, BarChart, Bar,
} from 'recharts'

// =============================================================
//  PAGE DASHBOARD (route "/dashboard")
//  Monitoring à 3 niveaux :
//   1. MÉTIER      -> vraies données Supabase (CA, commandes, courbes)
//   2. BASE DONNÉES -> santé technique mesurée (latence réelle, Realtime)
//   3. PLATEFORME  -> renvoi vers le vrai dashboard Vercel (assumé)
// =============================================================
const ICONES = { visite: '👀', clic: '👆', commande: '🛒', erreur: '💥' }

export default function Dashboard() {
  // Le timer auto tourne tant qu'on est sur cette page (pouls de fond)
  useGenerateurAuto(4, 500)

  const [commandes, setCommandes] = useState([])
  const [totalCommandes, setTotalCommandes] = useState(null) // vrai total en base
  const [latenceMs, setLatenceMs] = useState(null)
  const [realtimeOk, setRealtimeOk] = useState(false)
  const [evenements, setEvenements] = useState(null) // null = table pas encore créée

  // --- Chargement initial + mesure de la latence réelle ---
  async function charger() {
    if (!supabase) return
    const t0 = performance.now()
    const { data } = await supabase
      .from('orders')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(500)
    const t1 = performance.now()
    setLatenceMs(Math.round(t1 - t0)) // VRAIE latence de la requête
    setCommandes(data || [])

    // Le vrai nombre total de commandes (la liste ci-dessus s'arrête à 500)
    const { count } = await supabase
      .from('orders')
      .select('*', { count: 'exact', head: true })
    setTotalCommandes(count ?? null)

    // Journal des événements (visites, clics, commandes, erreurs)
    const { data: evts, error } = await supabase
      .from('evenements')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(30)
    setEvenements(error ? null : evts)
  }

  useEffect(() => {
    charger()

    // --- Realtime : le dashboard s'actualise quand une commande arrive ---
    if (!supabase) return
    const canal = supabase
      .channel('commandes-live')
      .on('postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'orders' },
        (payload) => {
          setCommandes((prev) => [payload.new, ...prev].slice(0, 500))
          setTotalCommandes((n) => (n == null ? n : n + 1))
        })
      .on('postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'evenements' },
        (payload) => {
          setEvenements((prev) => [payload.new, ...(prev || [])].slice(0, 30))
        })
      .subscribe((status) => {
        setRealtimeOk(status === 'SUBSCRIBED')
      })

    return () => { supabase.removeChannel(canal) }
  }, [])

  // --- Calculs métier ---
  const ca = commandes.reduce((s, c) => s + Number(c.total), 0)
  const nbManuel = commandes.filter((c) => c.source === 'manuel').length

  // Commandes par minute, sur les 20 dernières minutes avec de l'activité.
  // La clé contient la DATE + l'heure : sinon 14:05 d'hier et 14:05
  // d'aujourd'hui seraient additionnées dans le même point.
  const parMinute = {}
  commandes.forEach((c) => {
    const d = new Date(c.created_at)
    const cle = Math.floor(d.getTime() / 60000)
    parMinute[cle] = (parMinute[cle] || 0) + 1
  })
  const courbe = Object.entries(parMinute)
    .sort(([a], [b]) => Number(b) - Number(a))
    .slice(0, 20)
    .reverse()
    .map(([cle, nb]) => ({
      minute: new Date(Number(cle) * 60000).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
      nb,
    }))

  const Carte = ({ titre, valeur, sous }) => (
    <div style={{ border: '1px solid #e5e7eb', borderRadius: 12, padding: 16, flex: 1 }}>
      <div style={{ color: '#666', fontSize: 13 }}>{titre}</div>
      <div style={{ fontSize: 28, fontWeight: 'bold' }}>{valeur}</div>
      {sous && <div style={{ color: '#999', fontSize: 12 }}>{sous}</div>}
    </div>
  )

  const Section = ({ children }) => (
    <h2 style={{ marginTop: 32, borderBottom: '2px solid #2563eb', paddingBottom: 4 }}>{children}</h2>
  )

  return (
    <div style={{ maxWidth: 1000, margin: '0 auto', padding: 24 }}>
      <h1>📊 Dashboard de monitoring — VitaPet</h1>
      <p><a href="/">← Retour à la boutique</a> · <a href="/vercel">🔺 Coulisses Vercel</a></p>

      {/* ---------- NIVEAU 1 : MÉTIER ---------- */}
      <Section>1️⃣ Niveau métier (données réelles)</Section>
      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
        <Carte titre="Chiffre d'affaires" valeur={`${ca.toFixed(2)} €`} sous={`sur les ${commandes.length} dernières commandes`} />
        <Carte titre="Commandes" valeur={totalCommandes ?? commandes.length} sous="total en base" />
        <Carte titre="dont manuelles 🛒" valeur={nbManuel} sous="tes clics" />
      </div>
      <div style={{ height: 240, marginTop: 16 }}>
        <ResponsiveContainer>
          <LineChart data={courbe}>
            <XAxis dataKey="minute" /><YAxis allowDecimals={false} /><Tooltip />
            <Line type="monotone" dataKey="nb" stroke="#2563eb" strokeWidth={2} />
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* ---------- ÉVÉNEMENTS EN DIRECT ---------- */}
      <Section>📡 Événements en direct</Section>
      {evenements === null ? (
        <p style={{ color: '#92400e' }}>
          ⚠️ Table <code>evenements</code> introuvable : exécute <code>supabase/evenements.sql</code> dans
          Supabase → SQL Editor.
        </p>
      ) : evenements.length === 0 ? (
        <p style={{ color: '#666' }}>Aucun événement. Ouvre la boutique dans un autre onglet et clique.</p>
      ) : (
        <div style={{ border: '1px solid #e5e7eb', borderRadius: 12, maxHeight: 320, overflowY: 'auto' }}>
          {evenements.map((e) => (
            <div key={e.id} style={{ padding: '6px 12px', borderBottom: '1px solid #f3f4f6', fontSize: 14 }}>
              <span style={{ color: '#6b7280' }}>{new Date(e.created_at).toLocaleTimeString('fr-FR')}</span>
              {' '}{ICONES[e.type] || '•'} <strong>{e.type}</strong>
              {' '}<span style={{ color: '#6b7280' }}>{e.page}</span>
              {e.detail && <> — {e.detail}</>}
            </div>
          ))}
        </div>
      )}

      {/* ---------- NIVEAU 2 : BASE DE DONNÉES ---------- */}
      <Section>2️⃣ Niveau base de données (Supabase)</Section>
      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
        <Carte titre="Latence requête" valeur={latenceMs != null ? `${latenceMs} ms` : '...'} sous="mesurée en direct" />
        <Carte titre="Realtime" valeur={realtimeOk ? '🟢 connecté' : '🔴 déconnecté'} />
        <Carte titre="Lignes chargées" valeur={commandes.length} />
      </div>

      {/* ---------- NIVEAU 3 : PLATEFORME ---------- */}
      <Section>3️⃣ Niveau plateforme (Vercel)</Section>
      <div style={{
        border: '1px dashed #f59e0b', background: '#fffbeb',
        borderRadius: 12, padding: 16,
      }}>
        <p style={{ margin: 0 }}>
          ⚠️ Ces indicateurs ne se mesurent <strong>pas</strong> depuis le code :
          ils sont fournis par Vercel. Pour les consulter, ouvre ton projet sur
          Vercel puis :
        </p>
        <ul>
          <li><strong>Analytics</strong> → visiteurs, pages vues</li>
          <li><strong>Speed Insights</strong> → vitesse de chargement (Web Vitals)</li>
          <li><strong>Deployments → Logs</strong> → historique des déploiements</li>
        </ul>
        <p>
          🔺 Une partie de ces infos est rapatriée dans la page{' '}
          <a href="/vercel"><strong>Coulisses Vercel</strong></a> : derniers déploiements,
          bouton pour tester les logs, raccourcis vers chaque onglet.
        </p>
        <p style={{ margin: 0, color: '#92400e' }}>
          👉 C'est une vraie leçon de monitoring : certaines métriques, tu les
          mesures toi-même (ci-dessus), d'autres, c'est l'hébergeur qui te les donne.
        </p>
      </div>
    </div>
  )
}
