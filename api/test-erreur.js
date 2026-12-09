// =============================================================
//  FONCTION SERVEUR : /api/test-erreur
//  Elle plante EXPRÈS, pour l'exercice "je casse, je retrouve l'erreur".
//
//  Après un clic sur le bouton de la page /vercel :
//  Vercel → ton projet → onglet Logs → tu dois voir une ligne rouge
//  « 💥 Erreur volontaire » avec l'heure et le numéro du test.
//
//  ⚠️ Offre gratuite : les logs ne sont gardés qu'1 heure.
// =============================================================

export async function GET() {
  const numero = Math.floor(Math.random() * 9000) + 1000
  const heure = new Date().toLocaleTimeString('fr-FR', { timeZone: 'Europe/Paris' })

  // Ce message part dans les logs Vercel (pas dans le navigateur)
  console.error(`💥 Erreur volontaire n°${numero} déclenchée à ${heure} — exercice Module 5`)

  // On répond avec un code 500 = "erreur serveur" :
  // c'est ce code que Vercel colore en rouge dans les logs.
  return Response.json(
    { ok: false, numero, heure, message: 'Erreur volontaire envoyée dans les logs Vercel.' },
    { status: 500 },
  )
}
