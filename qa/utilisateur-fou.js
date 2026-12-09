// QA « utilisateur fou » — à lancer avec :
//   playwright-cli run-code --filename=qa/utilisateur-fou.js
// Change BASE pour tester une autre adresse (ex. http://localhost:5173).
async page => {
  const BASE = 'https://vitapet-olive.vercel.app';
  const r = [];
  const consoleErr = [];
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') consoleErr.push(`[${m.type()}] ${page.url()} ${m.text().slice(0, 160)}`); });
  page.on('pageerror', e => consoleErr.push(`[pageerror] ${page.url()} ${e.message.slice(0, 160)}`));
  const note = (test, ok, detail) => r.push({ test, ok, detail });
  const bouton = () => page.getByRole('button', { name: /Passer une commande/ });
  const message = async () => (await page.locator('p', { hasText: /Commande|Erreur|en cours/ }).first().textContent().catch(() => '')) || '';

  // On compte les commandes réellement envoyées à Supabase
  let envois = 0;
  page.on('request', q => { if (q.method() === 'POST' && q.url().includes('/rest/v1/orders')) envois++; });

  // 1. Mitraillage du bouton : 15 clics dans la même fraction de seconde
  await page.goto(BASE);
  await bouton().waitFor();
  envois = 0;
  await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /Passer/.test(x.textContent)); for (let i = 0; i < 15; i++) b.click(); });
  await page.waitForTimeout(6000);
  note('15 clics rapides sur « Passer une commande »', envois === 1,
    `${envois} commande(s) envoyée(s) pour 15 clics ; message : ${(await message()).trim()}`);

  // 2. Double-clic
  envois = 0;
  await bouton().dblclick();
  await page.waitForTimeout(4000);
  note('Double-clic sur le bouton', envois === 1, `${envois} commande(s) envoyée(s) ; message : ${(await message()).trim()}`);

  // 3. Clavier seul : Tab jusqu'au bouton puis Entrée
  await page.goto(BASE);
  await bouton().waitFor();
  let focus = '';
  for (let i = 0; i < 5 && !/Passer/.test(focus); i++) {
    await page.keyboard.press('Tab');
    focus = await page.evaluate(() => document.activeElement?.textContent || '');
  }
  await page.keyboard.press('Enter');
  await page.waitForTimeout(3000);
  note('Clavier seul (Tab + Entrée)', /Passer/.test(focus) && /✅/.test(await message()), `focus : ${focus.trim()} ; message : ${(await message()).trim()}`);

  // 4. Hors ligne puis clic
  await page.context().setOffline(true);
  await bouton().click();
  await page.waitForTimeout(2000);
  const msgOff = (await message()).trim();
  await page.context().setOffline(false);
  note('Clic hors connexion', /❌/.test(msgOff), `message : ${msgOff}`);

  // 5. Routes absurdes
  const attendu = { '/n-importe-quoi': /introuvable/, '/DASHBOARD': /Dashboard/, '/dashboard/': /Dashboard/, '/vercel/xyz': /introuvable/, '/<script>alert(1)</script>': /introuvable/, '/api/inexistant': /doesn.t exist/ };
  for (const [chemin, re] of Object.entries(attendu)) {
    const rep = await page.goto(BASE + chemin).catch(e => null);
    const titre = (await page.locator('h1').first().textContent({ timeout: 5000 }).catch(() => '(aucun h1)')) || '';
    note(`Route ${chemin}`, re.test(titre), `HTTP ${rep?.status()} → page « ${titre.trim()} »`);
  }

  // 6. Méthodes HTTP inattendues sur l'API
  for (const m of ['POST', 'DELETE']) {
    const rep = await page.request.fetch(BASE + '/api/deploiements', { method: m }).catch(() => null);
    note(`${m} /api/deploiements`, rep && rep.status() === 405, `HTTP ${rep?.status()}`);
  }

  // 7. Spam du bouton « Provoquer une erreur »
  await page.goto(BASE + '/vercel');
  const btnErr = page.getByRole('button', { name: /Provoquer une erreur/ });
  await btnErr.waitFor();
  for (let i = 0; i < 10; i++) await btnErr.click({ noWaitAfter: true });
  await page.waitForTimeout(4000);
  note('10 clics sur « Provoquer une erreur »', true, (await page.locator('text=/Erreur n°/').first().textContent().catch(() => '')).trim());

  // 8. Dashboard : chiffres cohérents avec la base ?
  await page.goto(BASE + '/dashboard');
  await page.waitForTimeout(4000);
  const nbAffiche = Number(await page.evaluate(() => document.body.innerText.match(/Commandes\n(\d+)/)?.[1]));
  note('Dashboard : nombre de commandes affiché', nbAffiche > 500, `${nbAffiche} commande(s) affichée(s) (la base en contient plus de 500 : doit dépasser 500)`);

  // 9. Mobile 320 px : débordement horizontal ?
  await page.setViewportSize({ width: 320, height: 640 });
  for (const chemin of ['/', '/dashboard', '/vercel']) {
    await page.goto(BASE + chemin);
    await page.waitForTimeout(2500);
    const deb = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    note(`Mobile 320 px ${chemin}`, deb <= 0, deb > 0 ? `déborde de ${deb} px` : 'pas de débordement');
  }
  await page.setViewportSize({ width: 1280, height: 800 });

  // 10. Précédent / Suivant / rechargements en rafale
  await page.goto(BASE);
  await page.goto(BASE + '/dashboard');
  await page.goBack(); await page.goForward(); await page.goBack();
  for (let i = 0; i < 5; i++) await page.reload({ waitUntil: 'commit' });
  await page.waitForLoadState('load');
  note('Précédent/Suivant + 5 rechargements', true, `page finale : ${page.url()} — « ${(await page.locator('h1').first().textContent()).trim()} »`);

  // 11. Onglet dashboard laissé ouvert : générateur automatique
  await page.goto(BASE + '/dashboard');
  const avant = await page.evaluate(() => document.body.innerText.match(/Commandes\n(\d+)/)?.[1]);
  await page.waitForTimeout(13000);
  const apres = await page.evaluate(() => document.body.innerText.match(/Commandes\n(\d+)/)?.[1]);
  note('Dashboard ouvert 13 s', true, `commandes affichées : ${avant} → ${apres}`);

  return { resultats: r, consoleErreurs: [...new Set(consoleErr)].slice(0, 40) };
}
