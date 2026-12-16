'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const Coll = require('../collegamenti.js');
let n = 0; const t = (nome, f) => { f(); n++; console.log('ok -', nome); };
const snap = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data/collegati/manuale-micologia.json'), 'utf8'));

t('livelli del Manuale mappati su A-E', () => {
  assert.deepStrictEqual(Coll.LIVELLI_MANUALE, { 'tradizionale': 'D', 'preclinica': 'C', 'clinica-preliminare': 'B', 'clinica-moderata': 'B', 'clinica-solida': 'A' });
  assert.ok(snap.voci.every((v) => v.evidenze.every((e) => 'ABCDE'.includes(e.livello))));
});
t('istantanea: 45 voci, commit e data presenti', () => {
  assert.strictEqual(snap.voci.length, 45);
  assert.match(snap.fonte.commit, /^[0-9a-f]{40}$/);
  assert.match(snap.fonte.data_sincronizzazione, /^\d{4}-\d{2}-\d{2}$/);
});
t('Amanita muscaria e Psilocybe cubensis sono solo sicurezza', () => {
  ['amanita-muscaria', 'psilocybe-cubensis'].forEach((s) => assert.strictEqual(snap.voci.find((v) => v.slug === s).solo_sicurezza, true));
});
t('ogni fonte citata in una voce esiste nella sua mappa fonti_citate', () => {
  snap.voci.forEach((v) => {
    const ids = [];
    v.evidenze.forEach((e) => ids.push(...e.fonti)); v.composti.forEach((c) => ids.push(...c.fonti)); v.meccanismi.forEach((m) => ids.push(...m.fonti));
    ids.forEach((i) => assert.ok(v.fonti_citate[i], v.slug + ': fonte mancante ' + i));
  });
});
t('le fonti "da-verificare" del Manuale restano segnalate', () => {
  const tutte = snap.voci.flatMap((v) => Object.values(v.fonti_citate));
  assert.ok(tutte.some((f) => f.verifica === 'da-verificare'));
  assert.ok(tutte.filter((f) => f.pmid).every((f) => /^\d+$/.test(f.pmid)));
});
t('nessuna voce del Manuale è marcata come verificata da Galenica', () => assert.ok(snap.voci.every((v) => v.verificato_da_galenica === false)));
t('urlSicuro accetta solo https', () => {
  assert.strictEqual(Coll.urlSicuro('javascript:alert(1)'), ''); assert.strictEqual(Coll.urlSicuro('http://x.it'), '');
  assert.strictEqual(Coll.urlSicuro('data:text/html,x'), ''); assert.strictEqual(Coll.urlSicuro('non un url'), '');
  assert.strictEqual(Coll.urlSicuro('https://esempio.it/a'), 'https://esempio.it/a');
});
t('validaImport scarta le voci senza fonti', () => {
  const r = Coll.validaImport({ formato: 'galenica-import-v1', fonte: { id: 'x', nome: 'X' }, voci: [{ nome: 'A', fonti: [] }, { nome: 'B', fonti: [{ tipo: 'PMID', rif: '123', titolo: 'Titolo', anno: '2020' }] }] });
  assert.strictEqual(r.voci.length, 1); assert.strictEqual(r.voci[0].nome, 'B'); assert.ok(r.errori.some((e) => /nessuna fonte/.test(e)));
  assert.strictEqual(r.voci[0].verificato_da_galenica, false); assert.strictEqual(r.voci[0].fonti_citate.r0.verifica, 'da-verificare');
});
t('validaImport rifiuta formato errato, fonte senza nome e url non https', () => {
  assert.strictEqual(Coll.validaImport({ voci: [] }).ok, false);
  assert.strictEqual(Coll.validaImport(null).ok, false);
  assert.strictEqual(Coll.validaImport({ formato: 'galenica-import-v1', fonte: { nome: 'X', url: 'http://x' }, voci: [{ nome: 'B', fonti: [{ rif: '1' }] }] }).ok, false);
});
t('validaImport: livello non valido ricade su C e url pericolosi vengono svuotati', () => {
  const r = Coll.validaImport({ formato: 'galenica-import-v1', fonte: { id: 'x', nome: 'X' }, voci: [{ nome: 'B', livello: 'Z', url: 'javascript:alert(1)', fonti: [{ tipo: 'Altro', rif: 'r', titolo: 't', url: 'javascript:alert(2)' }] }] });
  assert.strictEqual(r.voci[0].evidenze[0].livello, 'C'); assert.strictEqual(r.voci[0].origine_url, ''); assert.strictEqual(r.voci[0].fonti_citate.r0.url, '');
});
t('importazione senza dati di tossicità usa il principio di precauzione', () => {
  const r = Coll.validaImport({ formato: 'galenica-import-v1', fonte: { id: 'x', nome: 'X' }, voci: [{ nome: 'B', fonti: [{ rif: '1' }] }] });
  assert.match(r.voci[0].sicurezza.sintesi, /precauzione/);
});
t('dossier: avviso, nessun dosaggio, controlli non completati segnalati', () => {
  const md = Coll.costruisciDossier({ nome: 'P', tipo: 'farmaco', controlli: { fonti: true }, note: '' }, [snap.voci[0]], 'Patologia X');
  assert.match(md, /IPOTESI DI RICERCA NON VALIDATA/); assert.match(md, /dosi indicate sono solo quelle riportate/); assert.match(md, /NON COMPLETATO/);
  assert.match(md, /\[x\] Fonti "da verificare"/); assert.ok(!/\b\d+\s?(mg|g\/die|mg\/kg|ml)\b/i.test(md.split('## Ingredienti')[0]));
});
t('regola 11: voce importata con nome Amanita/Psilocybe è solo sicurezza anche se il flag è falso', () => {
  const r = Coll.validaImport({ formato: 'galenica-import-v1', fonte: { id: 'x', nome: 'X' }, voci: [{ nome: 'Amanita muscaria', solo_sicurezza: false, fonti: [{ rif: '1' }] }, { nome: 'Psilocybe cubensis', fonti: [{ rif: '1' }] }, { nome: 'Hericium', fonti: [{ rif: '1' }] }] });
  assert.strictEqual(r.voci[0].solo_sicurezza, true); assert.strictEqual(r.voci[1].solo_sicurezza, true); assert.strictEqual(r.voci[2].solo_sicurezza, false);
  assert.strictEqual(Coll.soloSicurezza(null), true);
});
t('omettiDosi: nel dossier le dosi copiate dagli studi sono omesse', () => {
  assert.ok(!/\d\s?mg/.test(Coll.omettiDosi('assunti 500 mg/die e 1,5 g per 8 settimane')));
  const v = Object.assign({}, snap.voci[0], { sicurezza: { sintesi: 'tollerato a 3 g/die' } });
  const md = Coll.costruisciDossier({ nome: 'P', tipo: 'farmaco', controlli: {}, note: 'prova 200 mg' }, [v], 'X');
  assert.ok(!/3 g\/die|200 mg/.test(md)); assert.match(md, /dose omessa/);
});
t('audit 2: generi/principi attivi vietati, dosi in forme non numeriche, titoli senza dosi', () => {
  ['Amanita', 'Galerina', 'Muscimolo', 'Acido ibotenico', 'Psilocibina'].forEach((n) => assert.strictEqual(Coll.soloSicurezza({ nome: n }), true, n));
  assert.strictEqual(Coll.soloSicurezza({ nome: 'Hericium erinaceus' }), false);
  assert.ok(!/3 capsule|100 %|2 gocce/.test(Coll.omettiDosi('3 capsule, 100 % e 2 gocce')));
  const md = Coll.costruisciDossier({ nome: 'P 10 mg', tipo: 'farmaco', controlli: {} }, [{ nome: 'Curcumina 500 mg', fonte: 'x', evidenze: [], fonti_citate: {}, lacune: ['3 capsule al giorno'] }], 'Obiettivo 10 mg');
  assert.ok(!/500 mg|10 mg|3 capsule/.test(md));
});
t('firma Opus: composti vietati, unità per esteso, voci senza fonti', () => {
  assert.strictEqual(Coll.soloSicurezza({ nome: 'Blend X', composti: [{ nome: 'psilocibina' }], fonti_citate: { a: {} } }), true);
  assert.ok(!/grammi/.test(Coll.omettiDosi('3 grammi al giorno e 20 milligrammi')));
  assert.strictEqual(Coll.soloSicurezza({ nome: 'Y', fonte: 'manuale-micologia', fonti_citate: {} }), true);
  const md = Coll.costruisciDossier({ nome: 'P', controlli: {} }, [{ nome: 'Amanita muscaria', fonte: 'x', fonti_citate: {} }], '');
  assert.ok(!/Amanita/.test(md));
});
t('proposte automatiche: dosi solo se documentate, esclusi sicurezza ed E, nessuna dose inventata', () => {
  const mk = (nome, liv, extra) => Object.assign({ id: nome, fonte: 'galenica', nome, categoria: nome, evidenze: [{ area: 'X', livello: liv, sintesi: 'ok', fonti: ['a'] }], fonti_citate: { a: { pmid: '1', verifica: 'pubmed' } }, sicurezza: { sintesi: 's' } }, extra || {});
  const cand = [mk('Farmaco A', 'A', { dosi_documentate: [{ testo: '10 mg al giorno', popolazione: 'adulti RCT', fonti: ['a'] }] }), mk('Erba B', 'C'), mk('Omeo', 'E'), mk('Amanita muscaria', 'C'), mk('Senza fonti', 'B', { fonti_citate: {}, fonte: 'x' })];
  const r = Coll.proponiComposizioni({ nome: 'X', termini_ricerca: [] }, cand);
  const nomi = r.proposte.map((p) => p.componenti.map((c) => c.nome).join('|')).join('#');
  assert.ok(/Farmaco A/.test(nomi) && /Erba B/.test(nomi)); assert.ok(!/Omeo|Amanita|Senza fonti/.test(nomi));
  const a = r.proposte[0].componenti[0]; assert.match(a.dosi[0], /Dose studiata: 10 mg al giorno.*PMID 1.*Non è una raccomandazione/);
  const b = r.proposte[1].componenti.find((c) => c.nome === 'Erba B'); assert.strictEqual(b.dosi.length, 0);
  assert.ok(r.esclusi.some((e) => /Amanita/.test(e.nome)));
  assert.deepStrictEqual(Coll.dosiDocumentate({ nome: 'Y', evidenze: [{ livello: 'B', sintesi: 'prende 5 mg', fonti: [] }] }), []);
  assert.strictEqual(Coll.dosiDocumentate({ nome: 'Amanita muscaria', dosi_documentate: [{ testo: '1 mg', fonti: ['a'] }] }).length, 0);
});
t('audit proposte: senza fonti, omeopatia di livello C, dose non attribuibile, alternative', () => {
  const base = { fonte: 'galenica', categoria: 'x', fonti_citate: { a: { pmid: '1' } }, sicurezza: {} };
  const e = (l, f) => [{ area: 'X', livello: l, sintesi: 'ok', fonti: f }];
  const r = Coll.proponiComposizioni({ nome: 'X' }, [
    Object.assign({}, base, { id: '1', nome: 'Nessuna fonte', evidenze: e('A', []), fonti_citate: {} }),
    Object.assign({}, base, { id: '2', nome: 'Rimedio omeopatico Arnica', categoria: 'omeopatia', evidenze: e('C', ['a']) }),
    Object.assign({}, base, { id: '3', nome: 'Alfa', evidenze: e('A', ['a']), gruppo_alternative: 'g' }),
    Object.assign({}, base, { id: '4', nome: 'Beta', evidenze: e('A', ['a']), gruppo_alternative: 'g' }),
    null, { nome: '', evidenze: [null] }]);
  const comp = r.proposte[0].componenti; assert.strictEqual(comp.length, 1); assert.strictEqual(comp[0].alternative.length, 1);
  assert.ok(r.esclusi.some((x) => /omeopat/i.test(x.motivo))); assert.ok(r.esclusi.some((x) => /Nessuna fonte/.test(x.nome)));
  assert.deepStrictEqual(Coll.dosiDocumentate({ nome: 'Z', evidenze: [{ livello: 'B', sintesi: 'topo 50 mg/kg', fonti: ['a', 'b'] }] }), []);
  assert.match(Coll.descriviDose({ fonti_citate: {} }, { testo: '6 g/die', popolazione: 'p', indicazione: 'la dermatite', fonti: ['a'] }), /per la dermatite: 6 g\/die/);
});
t('firma Opus 2: dose per kg solo preclinica, esiti negativi/supporto esclusi, fonti inesistenti, tossicità', () => {
  const ev = (l) => [{ area: 'ind', livello: l, sintesi: 'dato 50 mg/kg', fonti: ['a'] }];
  assert.deepStrictEqual(Coll.dosiDocumentate({ nome: 'A', evidenze: ev('B'), fonti_citate: { a: {} } }), []);
  const dc = Coll.dosiDocumentate({ nome: 'A', evidenze: ev('C'), fonti_citate: { a: {} } }); assert.strictEqual(dc.length, 1); assert.strictEqual(dc[0].indicazione, 'ind');
  assert.deepStrictEqual(Coll.dosiDocumentate({ nome: 'A', evidenze: ev('C'), fonti_citate: {} }), []);
  assert.deepStrictEqual(Coll.dosiDocumentate({ nome: 'A', dosi_documentate: [{ testo: '1 g', fonti: ['zz'] }], fonti_citate: { a: {} } }), []);
  const base = { fonte: 'galenica', categoria: 'x', fonti_citate: { a: { pmid: '1' } }, sicurezza: { sintesi: 'Tossicità e finestra terapeutica stretta' }, evidenze: [{ area: 'X', livello: 'C', fonti: ['a'] }] };
  const r = Coll.proponiComposizioni({ nome: 'X' }, [Object.assign({}, base, { nome: 'Tossico' }), Object.assign({}, base, { nome: 'Negativo', categoria: 'y', escludi_proposte: 'esito negativo' })]);
  assert.ok(r.esclusi.some((x) => x.nome === 'Negativo' && /negativo/.test(x.motivo))); assert.ok(r.proposte[0].componenti[0].avviso_tossicita);
  assert.match(r.proposte[0].avvisi[0], /propria iniziativa/);
});
t('dati reali: nessuna proposta unisce curcumina+paclitaxel a terapie di sottotipo; sacituzumab con avviso', () => {
  const pat = JSON.parse(require('fs').readFileSync('data/patologie/carcinoma-mammario-metastasi-ossee.json', 'utf8'));
  const cand = pat.composti.map((c, i) => { const ch = {}, ks = []; (c.fonti || []).forEach((f, k) => { ch['r' + k] = { pmid: f.rif, verifica: 'pubmed' }; ks.push('r' + k); });
    return { id: 'p' + i, fonte: 'galenica', nome: c.nome, categoria: c.classe, evidenze: [{ area: pat.nome, livello: c.livello, sintesi: c.sintesi, fonti: ks }], fonti_citate: ch, sicurezza: { sintesi: c.sicurezza }, gruppo_alternative: c.gruppo_alternative, escludi_proposte: c.escludi_proposte }; });
  const r = Coll.proponiComposizioni(pat, cand);
  r.proposte.forEach((p) => { const n = p.componenti.map((c) => c.nome).join('|'); assert.ok(!/Curcumina endovena/.test(n)); assert.ok(p.componenti.filter((c) => /Ribociclib|Sacituzumab|anti-HER2/.test(c.nome)).length <= 1); });
  assert.ok(r.esclusi.some((e) => /Curcumina endovena/.test(e.nome)));
});
t('osteoporosi: scheda completa, fonti PMID, dosi con fonte e proposte senza mix incompatibili', () => {
  const fs = require('fs'), pat = JSON.parse(fs.readFileSync('data/patologie/osteoporosi.json', 'utf8'));
  assert.ok(pat.conclusione && pat.conclusione.prodotti_naturali.length && pat.conclusione.piano_test.length);
  pat.composti.forEach((c) => { assert.ok(c.fonti.length, c.nome); (c.dosi_documentate || []).forEach((d) => d.fonti.forEach((pm) => assert.ok(c.fonti.some((f) => f.rif === pm), c.nome + ' ' + pm))); });
  const cand = pat.composti.map((c, i) => { const ch = {}, ks = []; c.fonti.forEach((f, k) => { ch['r' + k] = { pmid: f.rif, verifica: 'pubmed' }; ks.push('r' + k); });
    return { id: 'o' + i, fonte: 'galenica', nome: c.nome, categoria: c.classe, evidenze: [{ area: pat.nome, livello: c.livello, sintesi: c.sintesi, fonti: ks }], fonti_citate: ch, sicurezza: { sintesi: c.sicurezza }, gruppo_alternative: c.gruppo_alternative, escludi_proposte: c.escludi_proposte }; });
  const r = Coll.proponiComposizioni(pat, cand);
  r.proposte.forEach((p) => assert.ok(p.componenti.filter((c) => c.voce.gruppo_alternative).length <= 1));
  assert.ok(r.esclusi.some((e) => /Esercizio/.test(e.nome)));
});
(async () => {
  const mockFetch = async (u) => ({ ok: true, json: async () => (/contents\/src\/data\/species/.test(u) ? [{ name: 'a.json' }, { name: 'LEGGIMI.md' }] : /fonti\.json/.test(u) ? [{ id: 'f1', citazione: 'C', verifica: 'pubmed', pmid: '1' }] : { slug: 'a', nomeScientifico: 'A a', nomiComuni: { it: ['Aa'] }, tradizioni: [{ tradizione: 'MTC', sintesi: 's', usi: [] }], ricerca: { evidenzePerArea: [{ area: 'x', livello: 'clinica-solida', sintesi: 's', fonti: ['f1'] }] }, sicurezza: {} }) });
  const v = await Coll.caricaManualeDaRete({ id: 'm', repo_api: 'https://api.github.com/repos/u/r/contents/src/data', raw_base: 'https://raw.githubusercontent.com/u/r/main/src/data' }, mockFetch);
  assert.strictEqual(v.length, 1); assert.strictEqual(v[0].evidenze[0].livello, 'A'); assert.strictEqual(v[0].fonti_citate.f1.verifica, 'pubmed');
  n++; console.log('ok - caricamento da rete (con fetch simulato)');
  await assert.rejects(() => Coll.caricaManualeDaRete({ id: 'm', repo_api: 'https://x/y', raw_base: 'https://x' }, async () => ({ ok: false, status: 404, json: async () => ({}) })), /HTTP 404/);
  n++; console.log('ok - errore di rete gestito');
  console.log('\n' + n + ' test superati');
})().catch((e) => { console.error('FALLITO:', e.message); process.exit(1); });
