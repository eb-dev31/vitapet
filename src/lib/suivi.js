import { supabase } from './supabase'

// =============================================================
//  suivre(type, detail)
//  Enregistre un événement dans la table "evenements" de Supabase.
//  Le dashboard l'affiche aussitôt (Realtime).
//  Si la table n'existe pas encore, on ne casse rien : on ignore.
// =============================================================
export async function suivre(type, detail = null) {
  if (!supabase) return
  const { error } = await supabase
    .from('evenements')
    .insert({ type, page: window.location.pathname, detail })
  if (error) console.warn('[suivi] événement non enregistré :', error.message)
}
