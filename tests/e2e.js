'use strict';
/* Test nel browser. Uso: node tests/e2e.js <porta>  (serve la cartella del progetto su http://127.0.0.1:<porta>) */
const { chromium } = require('playwright');
const assert = require('assert');
const porta = process.argv[2] || '8765';
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ acceptDownloads: true }); const pg = await ctx.newPage();
  const errs = []; pg.on('console', (m) => m.type() === 'error' && errs.push(m.text())); pg.on('pageerror', (e) => errs.push(String(e)));
  pg.on('dialog', (d) => d.accept());
  let n = 0; const ok = (s) => { n++; console.log('ok -', s); };
  await pg.goto('http://127.0.0.1:' + porta + '/index.html'); await pg.waitForTimeout(800);

  await pg.click('#vie button[data-vista=fonti]');
  let t = await pg.innerText('#app');
  assert.ok(t.includes('Manuale di Micologia') && t.includes('45 voci') && t.includes('commit 6970937'), 'scheda Manuale'); ok('collegamento al Manuale di Micologia con commit e numero voci');
  assert.ok(t.includes('non sono verificati dalla piattaforma')); ok('avviso: dati importati non verificati');

  await pg.fill('#q', 'hericium'); await pg.waitForTimeout(200);
  await pg.click('button[data-az=det]'); t = await pg.innerText('#app');
  assert.ok(t.includes('Evidenze') && t.includes('Sicurezza') && t.includes('PMID')); ok('dettaglio con evidenze, sicurezza e PMID');

  await pg.fill('#q', 'amanita'); await pg.waitForTimeout(200);
  assert.strictEqual(await pg.locator('button[data-az=lab]').count(), 0); assert.ok((await pg.innerText('#app')).includes('solo sicurezza')); ok('Amanita muscaria: nessun pulsante laboratorio, segnalata come solo sicurezza');

  await pg.fill('#q', 'hericium'); await pg.waitForTimeout(200); await pg.click('button[data-az=lab]'); await pg.waitForTimeout(200);
  t = await pg.innerText('#app'); assert.ok(t.includes('Ingredienti (1)') && t.includes('Criniera di leone')); ok('ingrediente dal Manuale aggiunto al laboratorio');
  await pg.check('input[data-id=fonti]'); const dl = pg.waitForEvent('download'); await pg.click('button[data-az=esporta]'); const d = await dl;
  const md = require('fs').readFileSync(await d.path(), 'utf8');
  assert.ok(md.includes('IPOTESI DI RICERCA NON VALIDATA') && md.includes('NON COMPLETATO') && md.includes('[x] Fonti')); ok('dossier scaricato con avviso e controlli');

  await pg.click('#vie button[data-vista=patologie]'); await pg.fill('#q', ''); await pg.waitForTimeout(200); await pg.locator('button:has-text("Apri")').first().click();
  await pg.click('details.sez > summary:has-text("Composti")');
  await pg.locator('button:has-text("＋ Laboratorio")').first().click(); await pg.waitForTimeout(200);
  t = await pg.innerText('#app'); assert.ok(t.includes('Ingredienti (2)')); ok('composto di una patologia aggiunto al laboratorio');

  // importazione con contenuto malevolo
  const malevolo = { formato: 'galenica-import-v1', fonte: { id: 'prova', nome: 'Prova' }, voci: [
    { nome: '<img src=x onerror="window.__xss=1">', nome_scientifico: '<script>window.__xss=2</script>', livello: 'B', fonti: [{ tipo: 'Altro', rif: 'x', titolo: 'T', url: 'javascript:window.__xss=3' }] },
    { nome: 'Senza fonti', fonti: [] }] };
  await pg.route('https://esempio.test/imp.json', (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(malevolo) }));
  await pg.click('#vie button[data-vista=fonti]'); await pg.fill('#q', '');
  await pg.fill('#nl-nome', 'Prova'); await pg.fill('#nl-url', 'http://non-sicuro.test/x'); await pg.click('button[data-az=aggiungi]'); await pg.waitForTimeout(200);
  assert.ok((await pg.innerText('#app')).includes('indirizzo https valido')); ok('indirizzo http rifiutato');
  await pg.fill('#nl-nome', 'Prova'); await pg.fill('#nl-url', 'https://esempio.test/imp.json'); await pg.selectOption('#nl-tipo', 'json'); await pg.click('button[data-az=aggiungi]'); await pg.waitForTimeout(600);
  t = await pg.innerText('#app'); assert.ok(t.includes('Importate 1 voci') && t.includes('scartate: 1')); ok('importazione: voce senza fonti scartata');
  await pg.fill('#q', 'img'); await pg.waitForTimeout(200); await pg.click('button[data-az=det]'); await pg.waitForTimeout(200);
  assert.strictEqual(await pg.evaluate(() => window.__xss), undefined); assert.strictEqual(await pg.locator('#app img').count(), 0); assert.strictEqual(await pg.locator('#app script').count(), 0);
  assert.strictEqual(await pg.locator('#app a[href^="javascript"]').count(), 0); ok('codice malevolo importato: mostrato come testo, mai eseguito');

  // persistenza e offline: ricarica la pagina
  await pg.reload(); await pg.waitForTimeout(800); await pg.click('#vie button[data-vista=lab]'); assert.ok((await pg.innerText('#app')).includes('Ingredienti (2)')); ok('progetto salvato dopo il ricaricamento');
  // robustezza: dati strani in localStorage e voce importata di sola sicurezza
  await pg.evaluate(() => {
    localStorage.setItem('galenica.collegamenti', JSON.stringify([null, 5, { id: 'zz', nome: 'Z', tipo: 'json' }]));
    localStorage.setItem('galenica.import.zz', JSON.stringify([null, { id: 'a1', nome: 'Amanita muscaria', solo_sicurezza: false, fonte: 'zz', evidenze: [{ area: 'constructor', livello: 'B', sintesi: 's', fonti: [] }, { area: 'toString', livello: 'C', fonti: [] }] }]));
    localStorage.setItem('galenica.progetti', JSON.stringify([{ id: 'p0', nome: 'Rotto' }, null]));
  });
  await pg.reload(); await pg.waitForTimeout(800);
  await pg.click('#vie button[data-vista=fonti]'); await pg.fill('#q', 'amanita'); await pg.waitForTimeout(200);
  assert.strictEqual(await pg.locator('button[data-az=lab]').count(), 0); ok('voce importata "Amanita" con flag falso: nessun pulsante laboratorio');
  await pg.click('#vie button[data-vista=lab]'); await pg.waitForTimeout(200); assert.ok((await pg.innerText('#app')).includes('Laboratorio')); ok('laboratorio non si blocca con progetti e dati incompleti');
  await pg.evaluate(() => { localStorage.setItem('galenica.progetti', '{rotto'); }); await pg.reload(); await pg.waitForTimeout(800);
  await pg.click('#vie button[data-vista=lab]'); await pg.waitForTimeout(200); assert.ok((await pg.evaluate(() => localStorage.getItem('galenica.progetti.corrotto'))) !== null); ok('JSON corrotto: copia di salvaguardia e nessun arresto');
  // proposte automatiche del laboratorio
  await pg.evaluate(() => { localStorage.removeItem('galenica.progetti'); });
  await pg.reload(); await pg.waitForTimeout(800); await pg.click('#vie button[data-vista=lab]'); await pg.waitForTimeout(200);
  await pg.selectOption('#p-ob', { index: 1 }); await pg.click('button[data-az=genera]'); await pg.waitForTimeout(300);
  t = await pg.innerText('#app'); assert.ok(t.includes('Base clinica documentata') && t.includes('Dose studiata: 120 mg') && t.includes('Non è una raccomandazione') && t.includes('IPOTESI DI RICERCA NON VALIDATA')); ok('proposte automatiche con dose solo da fonte citata');
  assert.ok(!/Amanita|Psilocybe/.test(t.split('Proposte automatiche')[1].split('Esclusi:')[0])); ok('nessuna specie di sola sicurezza nelle proposte');
  await pg.click('button[data-az=usaProp] >> nth=0'); await pg.waitForTimeout(200); assert.ok((await pg.innerText('#app')).includes('componenti aggiunti')); ok('componenti della proposta aggiunti al progetto');
  assert.deepStrictEqual(errs.filter((e) => !/Failed to load resource|ERR_/.test(e)), []); ok('nessun errore in console');
  await b.close(); console.log('\n' + n + ' controlli superati');
})().catch((e) => { console.error('FALLITO:', e.message); process.exit(1); });
