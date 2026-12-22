'use strict';
/* Test nel browser. Uso: node tests/e2e.js <porta>  (serve la cartella del progetto su http://127.0.0.1:<porta>) */
const { chromium } = require('playwright');
const assert = require('assert'); const fs = require('fs');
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
  // ricerca per meccanismo o bersaglio
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  await pg.evaluate(() => { localStorage.removeItem('galenica.bersagli.import'); });
  await pg.reload(); await pg.waitForTimeout(800);
  await pg.click('#vie button[data-vista=bersagli]'); await pg.waitForTimeout(300);
  assert.strictEqual(await pg.locator('.cerca').isVisible(), false); ok('vista Bersagli: la ricerca patologie è nascosta');
  await pg.fill('#b-q', 'sclerostina'); await pg.click('button[data-bz=cerca]'); await pg.waitForTimeout(200);
  t = await pg.innerText('#app'); assert.ok(t.includes('Romosozumab') && t.includes('CHEMBL3580487') && t.includes('Molecole e farmaci che agiscono'));
  assert.ok((await pg.locator('a[href*="target_report_card/CHEMBL3580487"]').count()) >= 1); ok('ricerca per bersaglio: molecole con fonte ChEMBL cliccabile');
  assert.ok(t.includes('dati sperimentali o preclinici') && t.includes('Catalogo') === false && t.includes('non se siano utili o sicure')); ok('molecole sperimentali con avviso e avviso generale del catalogo in vista');
  await pg.fill('#b-q', 'alendronato'); await pg.press('#b-q', 'Enter'); await pg.waitForTimeout(200);
  t = await pg.innerText('#app'); assert.ok(t.includes('Farnesil pirofosfato') && t.includes('Trovata tramite questa molecola')); ok('ricerca per molecola: trova il bersaglio (tasto Invio)');
  await pg.click('button[data-bz=scheda][data-id=osteoporosi]'); await pg.waitForTimeout(300);
  assert.ok((await pg.innerText('#app')).includes('Meccanismi coinvolti')); ok('dal bersaglio alla scheda patologia');
  await pg.click('#vie button[data-vista=bersagli]'); await pg.waitForTimeout(200);
  await pg.fill('#b-q', 'xyzzy <b>x</b>'); await pg.fill('#b-ctx', 'osteoporosi'); await pg.click('button[data-bz=cerca]'); await pg.waitForTimeout(200);
  t = await pg.innerText('#app'); assert.ok(t.includes('Nessun bersaglio catalogato') && t.includes('Prepara la ricerca per la sessione'));
  const prep = await pg.inputValue('#b-prep'); assert.ok(prep.includes('xyzzy') && prep.includes('galenica-bersagli-v1') && prep.includes('Contesto: osteoporosi') && prep.includes('Senza fonte non inserire'));
  assert.ok((await pg.locator('#app a[href^="https://pubmed.ncbi.nlm.nih.gov/?term="]').count()) === 1 && (await pg.locator('#app a[href^="https://www.ebi.ac.uk/chembl"]').count()) === 1); ok('nessun risultato: testo pronto per la sessione e link alle banche dati');
  await pg.click('button[data-bz=copia]'); await pg.waitForTimeout(300);
  assert.ok((await pg.innerText('#b-stato')).includes('copiato')); assert.strictEqual(await pg.evaluate(() => navigator.clipboard.readText()), prep); ok('copia negli appunti del testo per la sessione');
  const risultato = { formato: 'galenica-bersagli-v1', bersagli: [{ nome: 'Zzbers <img src=x onerror="window.__xss=1">', gene: 'ZZB', sinonimi: ['zzbers'], fonti: [{ tipo: 'PMID', rif: '9', titolo: 'Fonte del bersaglio' }], molecole: [
    { nome: 'Molecola prova', azione: 'inibitore', stato: 'preclinico', tipo: 'naturale', note: 'Dose 300 mg', fonti: [{ tipo: 'PMID', rif: '1', titolo: 'Titolo', anno: '2020', url: 'javascript:window.__xss=2' }] },
    { nome: 'Senza fonti', fonti: [] }, { nome: 'Amanita muscaria', fonti: [{ tipo: 'PMID', rif: '2', titolo: 'T' }] }] }] };
  await pg.click('summary:has-text("Carica il risultato")'); await pg.fill('#b-imp', '{non json'); await pg.click('button[data-bz=carica]'); await pg.waitForTimeout(200);
  assert.ok((await pg.innerText('#app')).includes('non è un JSON valido')); ok('caricamento: JSON non valido rifiutato');
  await pg.click('button[data-bz=cerca]'); await pg.waitForTimeout(200); await pg.click('summary:has-text("Carica il risultato")'); assert.strictEqual(await pg.inputValue('#b-imp'), '{non json'); ok('il testo da caricare non si perde premendo Cerca');
  await pg.fill('#b-imp', JSON.stringify(risultato)); await pg.click('button[data-bz=carica]'); await pg.waitForTimeout(200);
  t = await pg.innerText('#app'); assert.ok(t.includes('Caricati 1 bersagli') && t.includes('scartati: 2') && t.includes('Restano non verificati')); ok('caricamento: valido accettato, senza fonti e tossica scartate');
  await pg.fill('#b-q', 'zzbers'); await pg.click('button[data-bz=cerca]'); await pg.waitForTimeout(200);
  t = await pg.innerText('#app'); assert.ok(t.includes('Molecola prova') && t.includes('non verificato dalla piattaforma') && t.includes('Prodotto naturale') && t.includes('non verificato dalla piattaforma') && !t.includes('300 mg'));
  assert.strictEqual(await pg.evaluate(() => window.__xss), undefined); assert.strictEqual(await pg.locator('#app img').count(), 0); assert.strictEqual(await pg.locator('#app a[href^="javascript"]').count(), 0); ok('risultato caricato: segnalato non verificato, dosi omesse, nessun codice eseguito');
  await pg.reload(); await pg.waitForTimeout(800); await pg.click('#vie button[data-vista=bersagli]'); await pg.fill('#b-q', 'zzbers'); await pg.click('button[data-bz=cerca]'); await pg.waitForTimeout(200);
  assert.ok((await pg.innerText('#app')).includes('Molecola prova')); ok('risultato caricato: resta dopo il ricaricamento');
  await pg.evaluate(() => localStorage.setItem('galenica.bersagli.import', '{rotto')); await pg.reload(); await pg.waitForTimeout(800);
  await pg.click('#vie button[data-vista=bersagli]'); await pg.fill('#b-q', 'sclerostina'); await pg.click('button[data-bz=cerca]'); await pg.waitForTimeout(200);
  assert.ok((await pg.innerText('#app')).includes('Romosozumab') && (await pg.evaluate(() => localStorage.getItem('galenica.bersagli.import.corrotto'))) !== null); ok('dati caricati corrotti: copia di salvaguardia e nessun arresto');
  // elenco a tendina delle ricerche fatte
  await pg.evaluate(() => localStorage.removeItem('galenica.bersagli.cercati')); await pg.reload(); await pg.waitForTimeout(800); await pg.click('#vie button[data-vista=bersagli]');
  assert.strictEqual(await pg.locator('#b-rec').count(), 0); ok('elenco ricerche: assente finché non si cerca');
  await pg.fill('#b-q', 'PTHrP'); await pg.click('button[data-bz=cerca]'); await pg.fill('#b-q', 'sclerostina <b>x</b>'); await pg.press('#b-q', 'Enter'); await pg.fill('#b-q', 'pthrp'); await pg.click('button[data-bz=cerca]'); await pg.waitForTimeout(200);
  let ops = await pg.$$eval('#b-rec option', (o) => o.map((x) => x.textContent));
  assert.strictEqual(ops.length, 3); assert.ok(ops[1] === 'pthrp' && ops[2].startsWith('sclerostina')); ok('elenco ricerche: più recente per prima, senza doppioni (maiuscole ignorate)');
  assert.strictEqual(await pg.locator('#app b:has-text("x")').count(), 0); ok('elenco ricerche: testo non interpretato come HTML');
  await pg.reload(); await pg.waitForTimeout(800); await pg.click('#vie button[data-vista=bersagli]');
  assert.strictEqual(await pg.locator('#b-rec option').count(), 3); ok('elenco ricerche: resta dopo il ricaricamento');
  await pg.selectOption('#b-rec', { index: 2 }); await pg.waitForTimeout(200);
  assert.ok((await pg.inputValue('#b-q')).startsWith('sclerostina') && (await pg.innerText('#app')).includes('Sclerostina')); ok('elenco ricerche: scegliere una voce rifà la ricerca');
  await pg.selectOption('#b-rec', { index: 2 }); await pg.waitForTimeout(200);
  assert.strictEqual(await pg.inputValue('#b-q'), 'pthrp'); await pg.selectOption('#b-rec', { index: 0 }).catch(() => {}); ok('elenco ricerche: la voce scelta sale in cima');
  await pg.evaluate(() => localStorage.setItem('galenica.bersagli.cercati', '{rotto')); await pg.reload(); await pg.waitForTimeout(800); await pg.click('#vie button[data-vista=bersagli]');
  assert.strictEqual(await pg.locator('#b-rec').count(), 0); ok('elenco ricerche: dati corrotti ignorati');
  await pg.fill('#b-q', 'RANKL'); await pg.click('button[data-bz=cerca]'); await pg.click('button[data-bz=svuotaC]'); await pg.waitForTimeout(200);
  assert.strictEqual(await pg.locator('#b-rec').count(), 0); assert.strictEqual(await pg.evaluate(() => localStorage.getItem('galenica.bersagli.cercati')), null); ok('elenco ricerche: «Svuota l\'elenco»');
  // PDF dei risultati
  await pg.evaluate(() => localStorage.removeItem('galenica.bersagli.cercati')); await pg.reload(); await pg.waitForTimeout(800); await pg.click('#vie button[data-vista=bersagli]');
  assert.strictEqual(await pg.locator('button[data-bz=pdfTutte]').count(), 0); ok('PDF: «tutte le ricerche» assente senza ricerche');
  await pg.fill('#b-q', 'sclerostina'); await pg.click('button[data-bz=cerca]'); await pg.fill('#b-q', 'PTHrP'); await pg.click('button[data-bz=cerca]'); await pg.waitForTimeout(200);
  const dl1 = pg.waitForEvent('download'); await pg.click('button[data-bz=pdfUna]'); const d1 = await dl1;
  assert.ok(/^galenica-ricerca-\d{4}-\d{2}-\d{2}\.pdf$/.test(d1.suggestedFilename())); const f1 = fs.readFileSync(await d1.path()); assert.ok(f1.slice(0, 5).toString() === '%PDF-' && f1.length > 2000); ok('PDF: questa ricerca si scarica ed è un PDF');
  await pg.waitForTimeout(200); assert.ok((await pg.innerText('#app')).includes('PDF creato'));
  const dl2 = pg.waitForEvent('download'); await pg.click('button[data-bz=pdfTutte]'); const d2 = await dl2;
  assert.ok(/^galenica-ricerche-/.test(d2.suggestedFilename())); const f2 = fs.readFileSync(await d2.path()); assert.ok(f2.length > f1.length); ok('PDF: tutte le ricerche (più grande di quello di una sola)');
  await pg.fill('#b-q', ''); await pg.click('button[data-bz=cerca]'); await pg.waitForTimeout(200);
  assert.strictEqual(await pg.locator('button[data-bz=pdfUna]').count(), 0); ok('PDF: «questa ricerca» solo con una ricerca attiva');
  assert.deepStrictEqual(errs.filter((e) => !/Failed to load resource|ERR_/.test(e)), []); ok('nessun errore in console');
  await b.close(); console.log('\n' + n + ' controlli superati');
})().catch((e) => { console.error('FALLITO:', e.message); process.exit(1); });
