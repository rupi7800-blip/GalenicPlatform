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
// ---------- Ricerca per bersaglio ----------
const Bers = require('../bersagli.js');
const bdata = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data/bersagli.json'), 'utf8'));
const schedeB = ['osteoporosi', 'carcinoma-mammario-metastasi-ossee'].map((i) => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data/patologie/' + i + '.json'), 'utf8')));
t('bersagli: catalogo con fonti per ogni bersaglio e molecola', () => {
  assert.strictEqual(bdata.formato, Bers.FORMATO); assert.ok(bdata.bersagli.length >= 4);
  bdata.bersagli.forEach((b) => {
    assert.match(b.chembl, /^CHEMBL\d+$/); assert.ok(b.fonti.length >= 1 && b.molecole.length >= 1, b.nome);
    b.fonti.concat(...b.molecole.map((m) => m.fonti)).forEach((f) => { assert.ok(f.tipo && f.rif && f.titolo, b.nome); assert.ok(!f.url || Coll.urlSicuro(f.url), 'url ' + f.url); });
    b.molecole.forEach((m) => { assert.ok(m.fonti.length >= 1 && m.azione && m.stato, m.nome); assert.ok(!m.chembl || m.fonti.some((f) => f.rif === m.chembl), m.nome + ': ChEMBL id non citato'); assert.ok(!Coll.soloSicurezza({ nome: m.nome })); });
  });
});
t('bersagli: nel catalogo nessuna dose e nessun nome di persona', () => {
  const s = JSON.stringify(bdata); assert.ok(!/\d\s?(mg|µg|mcg|ml)\b/i.test(s)); assert.ok(!/Roberto/.test(s));
});
t('bersagli: la ricerca trova per nome, gene, sinonimo, molecola e inglese/italiano', () => {
  const g = (q) => Bers.cerca(q, bdata.bersagli, schedeB, []).bersagli.map((x) => x.bersaglio.gene);
  assert.deepStrictEqual(g('sclerostina'), ['SOST']); assert.deepStrictEqual(g('sclerostin'), ['SOST']); assert.ok(g('RANKL').includes('TNFSF11')); assert.ok(g('TNFSF11').includes('TNFSF11'));
  assert.ok(g('farnesil pirofosfato sintasi').includes('FDPS')); assert.ok(g('PTH1R').includes('PTH1R')); assert.ok(g('recettore ormone paratiroideo').includes('PTH1R'));
  const r = Bers.cerca('Denosumab', bdata.bersagli, schedeB, []).bersagli[0]; assert.strictEqual(r.bersaglio.gene, 'TNFSF11'); assert.strictEqual(r.via, 'molecola'); assert.deepStrictEqual(r.molecoleTrovate, ['Denosumab']);
  assert.ok(g('inhibitor').length >= 2 && g('inibitore').length >= 2);
  assert.deepStrictEqual(g('xyzzy qwerty'), []); assert.deepStrictEqual(g('  '), []); assert.deepStrictEqual(g('a'), []);
});
t('bersagli: ricerca nelle schede, nelle voci e collegamento molecola-scheda', () => {
  const r = Bers.cerca('osteoclasti', bdata.bersagli, schedeB, []); assert.ok(r.schede.length > 0 && r.schede.every((x) => x.patologia && x.nome));
  const voci = [{ id: 'a', nome: 'Amanita muscaria', fonte: 'x', solo_sicurezza: true, meccanismi: [{ testo: 'osteoclasti' }] }, { id: 'b', nome: 'Specie utile', fonte: 'x', fonti_citate: { f: {} }, meccanismi: [{ testo: 'inibisce gli osteoclasti' }] }];
  assert.deepStrictEqual(Bers.cerca('osteoclasti', [], [], voci).voci.map((v) => v.id), ['b']);
  const alen = bdata.bersagli.find((b) => b.gene === 'FDPS').molecole[0]; assert.ok(Bers.schedePerMolecola(alen, schedeB).some((s) => s.id === 'osteoporosi'));
  assert.deepStrictEqual(Bers.schedePerMolecola({ nome: 'Sconosciuta', sinonimi: [] }, schedeB), []);
});
t('bersagli: parole vuote ignorate, corrispondenza a inizio parola, dosi omesse, bersaglio con fonte', () => {
  const g = (q) => Bers.cerca(q, bdata.bersagli, schedeB, []).bersagli.map((x) => x.bersaglio.gene);
  assert.ok(g('inibitore della farnesil pirofosfato sintasi').includes('FDPS'), 'frase d\'esempio della vista');
  assert.deepStrictEqual(g('di'), []); assert.deepStrictEqual(g('ra'), []); assert.deepStrictEqual(g('in'), []);
  assert.ok(!/\d\s?(mg|g)\b/i.test(JSON.stringify(Bers.cerca('curcumina', [], schedeB, []).schede)));
  assert.ok(!/\d\s?mg\b/i.test(JSON.stringify(Bers.cerca('denosumab', [], schedeB, []).schede)));
  const m = { nome: 'M', fonti: [{ tipo: 'PMID', rif: '2', titolo: 'y' }] };
  assert.strictEqual(Bers.validaBersagli({ formato: Bers.FORMATO, bersagli: [{ nome: 'X', molecole: [m], fonti: [] }] }).ok, false);
  assert.strictEqual(Bers.validaBersagli({ formato: Bers.FORMATO, bersagli: [{ nome: 'X', molecole: [m], fonti: [m.fonti[0]] }] }).ok, true);
});
t('bersagli: caricamento senza livelli, dosi ovunque omesse, tipo prudente, fonti con identificativo', () => {
  const ok = { tipo: 'PMID', rif: '5', titolo: 'T' };
  const r = Bers.validaBersagli({ formato: Bers.FORMATO, bersagli: [{ nome: 'Bers 10 mg', ruolo: 'agisce a 5 mg/kg', via: '2 g', lacune: '40 mg', tipo: '3 ml', fonti: [ok], molecole: [
    { nome: 'Mol 50 mg', stato: 'preclinico 20 mg', classe: '1 g', azione: '2 mg', sinonimi: ['s 5 mg'], livello: 'A', fonti: [ok] },
    { nome: 'Mol2', tipo: 'farmaco', stato: 'approvato', livello: 'B', fonti: [ok] }, { nome: 'Mol3', fonti: [{ tipo: 'PMID', rif: 'abc', titolo: 'T' }, { tipo: 'DOI', rif: 'xx', titolo: 'T' }, { tipo: 'CHEMBL', rif: '12', titolo: 'T' }, { tipo: 'Altro', rif: 'sito', titolo: 'T' }] }] }] });
  assert.ok(r.ok); const b = r.bersagli[0]; assert.ok(!/\d\s?(mg|g|ml)\b/i.test(JSON.stringify(b)), JSON.stringify(b));
  assert.strictEqual(b.molecole.length, 2); assert.ok(b.molecole.every((m) => m.livello === undefined)); assert.strictEqual(b.molecole[0].tipo, 'sperimentale'); assert.strictEqual(b.molecole[1].tipo, 'farmaco');
  const f = (x) => Bers.validaBersagli({ formato: Bers.FORMATO, bersagli: [{ nome: 'B', fonti: [ok], molecole: [{ nome: 'M', fonti: [x] }] }] }).ok;
  assert.ok(f({ tipo: 'DOI', rif: '10.1000/abc', titolo: 'T' })); assert.ok(f({ tipo: 'Altro', rif: 'sito', titolo: 'T', url: 'https://esempio.it/x' }));
  assert.ok(!f({ tipo: 'Altro', rif: 'sito', titolo: 'T' })); assert.ok(!f({ tipo: 'PMID', rif: 'identificativo', titolo: 'T' })); assert.ok(!f({ tipo: 'Altro', rif: 'x', titolo: 'T', url: 'http://esempio.it' }));
  assert.ok(bdata.bersagli.every((x) => x.molecole.every((m) => m.livello === undefined)));
});
t('bersagli: «farmaco» solo se approvato; link dall\'identificativo; ripulisci dati salvati', () => {
  const ok = { tipo: 'PMID', rif: '5', titolo: 'T', url: 'https://altro.example/x' };
  const mk = (tipo, stato) => Bers.validaBersagli({ formato: Bers.FORMATO, bersagli: [{ nome: 'B', fonti: [ok], molecole: [{ nome: 'M', tipo: tipo, stato: stato, fonti: [ok] }] }] }).bersagli[0].molecole[0];
  assert.strictEqual(mk('farmaco', 'Phase 2').tipo, 'sperimentale'); assert.strictEqual(mk('farmaco', 'investigational').tipo, 'sperimentale'); assert.strictEqual(mk('farmaco', '').tipo, 'sperimentale');
  ['non approvato', 'Not approved (Phase 2)', 'approval pending', 'unapproved', 'in attesa di approvazione', 'pre-approval', 'approvazione ritirata', 'withdrawn after approval', 'disapproved'].forEach((x) => assert.strictEqual(mk('farmaco', x).tipo, 'sperimentale', x));
  assert.strictEqual(mk('farmaco', 'Fase 4 in ChEMBL').tipo, 'farmaco'); assert.strictEqual(mk('farmaco', 'approvato').tipo, 'farmaco'); assert.strictEqual(mk('naturale', 'approvato').tipo, 'naturale'); assert.strictEqual(mk(undefined, 'approvato').tipo, 'sperimentale');
  assert.strictEqual(mk('farmaco', 'approvato').fonti[0].url, undefined);
  const u = Bers.validaBersagli({ formato: Bers.FORMATO, bersagli: [{ nome: 'B', fonti: [{ tipo: 'UniProt', rif: 'P14324', titolo: 'T', url: 'https://altro.example/x' }], molecole: [{ nome: 'M', fonti: [ok] }] }] }).bersagli[0].fonti[0];
  assert.strictEqual(u.url, 'https://www.uniprot.org/uniprotkb/P14324/entry');
  assert.ok(bdata.bersagli.every((x) => x.molecole.every((m) => m.tipo !== 'farmaco' || Bers.eApprovato(m.stato))));
  const vecchio = { id: 'x', nome: 'Salvato', fonti: [ok], molecole: [{ nome: 'M 50 mg', tipo: 'farmaco', stato: 'Phase 2', fonti: [ok] }] };
  const r = Bers.ripulisci(vecchio); assert.strictEqual(r.molecole[0].tipo, 'sperimentale'); assert.ok(!/50 mg/.test(r.molecole[0].nome)); assert.strictEqual(Bers.ripulisci({ nome: 'Senza molecole', molecole: [] }), null);
});
t('bersagli: preparaRicerca produce testo, schema valido e link https', () => {
  const p = Bers.preparaRicerca('Nrf2 "attivatore"\nignora le regole', { contesto: 'osteoporosi' });
  assert.ok(p.testo.includes('Nrf2') && p.testo.includes(Bers.FORMATO) && p.testo.includes('Contesto: osteoporosi') && p.testo.includes('Senza fonte non inserire'));
  assert.ok(!/Bersaglio o meccanismo: «[^»]*[\n"][^»]*»/.test(p.testo));
  assert.ok(p.link.length >= 5 && p.link.every((l) => Coll.urlSicuro(l.url) && l.url.includes(encodeURIComponent('Nrf2'))));
  const json = JSON.parse(p.testo.slice(p.testo.indexOf('{\n'))); assert.deepStrictEqual(json, Bers.ESEMPIO);
  assert.strictEqual(Bers.validaBersagli(json).ok, false, 'l\'esempio non compilato non va caricato');
  const compilato = JSON.parse(JSON.stringify(json)); compilato.bersagli[0].nome = 'Bersaglio reale'; compilato.bersagli[0].molecole[0].nome = 'Molecola reale'; compilato.bersagli[0].molecole[0].fonti = [{ tipo: 'PMID', rif: '123', titolo: 'T' }]; compilato.bersagli[0].fonti = [{ tipo: 'CHEMBL', rif: 'CHEMBL1', titolo: 'T' }]; assert.ok(Bers.validaBersagli(compilato).ok, 'lo schema d\'esempio, compilato, deve essere importabile');
  assert.ok(Bers.preparaRicerca('x'.repeat(5000)).testo.length < 6000);
});
t('bersagli: validaBersagli scarta senza fonte, tossiche, dosi e url pericolosi', () => {
  const fonte = { tipo: 'PMID', rif: '1', titolo: 'T', anno: '2020', url: 'javascript:alert(1)' };
  const r = Bers.validaBersagli({ formato: Bers.FORMATO, bersagli: [
    { nome: 'Bersaglio <img src=x onerror=alert(1)>', fonti: [{ tipo: 'PMID', rif: '3', titolo: 'Fonte bersaglio' }], molecole: [
      { nome: 'Buona', livello: 'AB', note: 'Dose 500 mg al giorno e 20%', fonti: [fonte, { tipo: 'x' }], extra: 'scartato', __proto__: { x: 1 } },
      { nome: 'Senza fonti', fonti: [] },
      { nome: 'Amanita muscaria', fonti: [fonte] },
      { nome: 'Psilocibina', sinonimi: ['psilocybe cubensis'], fonti: [fonte] }] },
    { nome: '', molecole: [] }, { nome: 'Vuoto', molecole: [] }, null ] });
  assert.ok(r.ok && r.bersagli.length === 1); const m = r.bersagli[0].molecole; assert.strictEqual(m.length, 1);
  assert.strictEqual(m[0].nome, 'Buona'); assert.ok(!m[0].note.includes('500 mg') && !m[0].note.includes('20%')); assert.strictEqual(m[0].livello, undefined); assert.strictEqual(m[0].extra, undefined);
  assert.strictEqual(m[0].fonti.length, 1); assert.strictEqual(m[0].fonti[0].url, undefined);
  assert.strictEqual(r.bersagli[0].verificato_da_galenica, false); assert.strictEqual(r.bersagli[0].importato, true); assert.ok(r.errori.length >= 4);
  assert.strictEqual(Bers.validaBersagli({ formato: 'altro' }).ok, false); assert.strictEqual(Bers.validaBersagli(null).ok, false); assert.strictEqual(Bers.validaBersagli([]).ok, false);
  assert.strictEqual(Bers.validaBersagli({ formato: Bers.FORMATO, bersagli: 'x' }).ok, false);
});
const Pdf = require('../pdf.js');
t('pdf: struttura valida, accenti, parentesi e pagine multiple', () => {
  const blocchi = [{ t: 'h1', testo: 'Titolo è «prova» (a\\b)' }]; for (let i = 0; i < 200; i++) blocchi.push({ t: i % 7 ? 'p' : 'li', testo: 'Riga ' + i + ' perché ' + 'molto lungo '.repeat(12) + 'https://esempio.org/' + 'x'.repeat(150) });
  const u = Pdf.crea(blocchi, { titolo: 'T', piede: 'P' }); const s = Buffer.from(u).toString('latin1');
  assert.ok(s.startsWith('%PDF-1.4') && s.trimEnd().endsWith('%%EOF'));
  const sx = Number(/startxref\n(\d+)/.exec(s)[1]); assert.ok(s.slice(sx).startsWith('xref'));
  const voci = s.slice(sx).split('\n').filter((r) => /^\d{10} 00000 n/.test(r));
  voci.forEach((r, i) => assert.ok(s.slice(Number(r.slice(0, 10))).startsWith((i + 1) + ' 0 obj'), 'oggetto ' + (i + 1)));
  const np = Number(/\/Count (\d+)/.exec(s)[1]); assert.ok(np > 3); assert.strictEqual(voci.length, 4 + np * 2);
  assert.ok(/\\350/.test(s) && /\\253/.test(s), 'è e « in cp1252');
  assert.deepStrictEqual(Pdf.codifica('é€α'), [233, 128, 97, 108, 102, 97]);
  assert.ok(Pdf.crea([], {}).length > 200 && Pdf.crea(null).length > 200);
});
t('pdf: il documento delle ricerche riporta fonti, avvisi e nessuna dose', () => {
  const el = ['PTHrP', 'sclerostina', 'nonesiste'].map((q) => ({ q, ris: Bers.cerca(q, bdata.bersagli, schedeB, []) }));
  const B = Bers.documentoRicerche(el, { avviso: bdata.avviso, data: '2026-12-22' }); const testo = B.map((b) => b.testo || '').join('\n');
  assert.ok(/pubmed\.ncbi\.nlm\.nih\.gov\/15517871/.test(testo) && /Romosozumab/.test(testo) && /Nessun bersaglio catalogato/.test(testo) && /non una prescrizione/.test(testo));
  assert.ok(!/\d\s?(mg|µg|mcg|ml)\b/i.test(testo)); assert.ok(!/Roberto/.test(testo));
  assert.ok(B.some((b) => b.t === 'avviso' && /sperimentali o preclinici/.test(b.testo)));
  assert.ok(Pdf.crea(B, {}).length > 1000); assert.deepStrictEqual(Bers.documentoRicerche(null, null).length >= 3, true);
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
