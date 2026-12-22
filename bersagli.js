/* Ricerca per meccanismo molecolare o bersaglio: quali molecole e farmaci agiscono su di esso.
   Funzioni pure, senza accesso al browser (testabili in Node). Dipende da collegamenti.js (Coll). */
(function (root) {
  'use strict';
  const Coll = typeof require !== 'undefined' && typeof module !== 'undefined' ? require('./collegamenti.js') : root.Coll;
  const FORMATO = 'galenica-bersagli-v1';
  const arr = (x) => (Array.isArray(x) ? x : []);
  const tx = (x, max) => Coll.omettiDosi(txt(x, max));
  const txt = (x, max) => (typeof x === 'string' ? x.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max || 600) : '');

  /** Minuscolo, senza accenti né punteggiatura. */
  const norm = (s) => String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9+\- ]+/g, ' ').replace(/\s+/g, ' ').trim();

  // Equivalenze minime italiano/inglese: chi scrive "inhibitor" trova anche "inibitore".
  const EQUIV = { inhibitor: ['inibitore', 'inibitori'], inibitore: ['inhibitor'], inibitori: ['inhibitor'], agonist: ['agonista'], agonista: ['agonist'], antagonist: ['antagonista'], antagonista: ['antagonist'],
    receptor: ['recettore'], recettore: ['receptor'], enzyme: ['enzima'], enzima: ['enzyme'], kinase: ['chinasi'], chinasi: ['kinase'], bone: ['osso', 'osseo'], osso: ['bone'], osseo: ['bone'],
    antibody: ['anticorpo'], anticorpo: ['antibody'], sclerostin: ['sclerostina'], sclerostina: ['sclerostin'] };
  const STOP = ['di', 'del', 'della', 'dello', 'dei', 'delle', 'degli', 'da', 'dal', 'dalla', 'in', 'nel', 'nella', 'su', 'sul', 'sulla', 'per', 'con', 'e', 'ed', 'il', 'lo', 'la', 'le', 'gli', 'un', 'una', 'the', 'of', 'and', 'for', 'to', 'on', 'in', 'a'];
const token = (q) => norm(q).split(' ').filter((t) => t.length > 1 && STOP.indexOf(t) < 0);
  const varianti = (t) => [t].concat(EQUIV[t] || []);

  const haystack = (b) => norm([b.nome, b.gene, b.uniprot, b.chembl, arr(b.sinonimi).join(' '), b.tipo, b.via, b.ruolo].join(' '));
  const hayMol = (m) => norm([m.nome, arr(m.sinonimi).join(' '), m.chembl, m.azione, m.classe, m.stato, m.note].join(' '));
  const hayNomi = (b) => norm([b.nome, b.gene, arr(b.sinonimi).join(' ')].join(' '));
  // Corrispondenza per inizio di parola (non per pezzo di parola); con 2 lettere solo parola intera.
  const contiene = (h, t) => varianti(t).some((v) => (v.length >= 3 ? (' ' + h).indexOf(' ' + v) >= 0 : (' ' + h + ' ').indexOf(' ' + v + ' ') >= 0));

  /** Cerca nei bersagli catalogati, nelle schede patologia e nelle voci delle fonti collegate. */
  function cerca(q, bersagli, schede, voci) {
    const T = token(q);
    const ris = { bersagli: [], schede: [], voci: [] };
    if (!T.length) return ris;
    arr(bersagli).filter((b) => b && typeof b === 'object').forEach((b) => {
      const hb = haystack(b), hn = hayNomi(b), mols = arr(b.molecole).filter((m) => m && typeof m === 'object'), hm = mols.map(hayMol);
      const ok = T.every((t) => contiene(hb, t) || hm.some((h) => contiene(h, t)));
      if (!ok) return;
      const viaBersaglio = T.every((t) => contiene(hb, t));
      const punti = T.reduce((s, t) => s + (contiene(hn, t) ? 3 : contiene(hb, t) ? 2 : 1), 0);
      const trovate = viaBersaglio ? [] : mols.filter((m, i) => T.some((t) => contiene(hm[i], t))).map((m) => m.nome);
      ris.bersagli.push({ bersaglio: b, punti: punti, via: viaBersaglio ? 'bersaglio' : 'molecola', molecoleTrovate: trovate });
    });
    ris.bersagli.sort((a, b) => b.punti - a.punti);
    // Schede della piattaforma: corrispondenza testuale (non una mappatura curata dei bersagli).
    arr(schede).forEach((p) => {
      if (!p) return;
      arr(p.composti).forEach((c) => {
        const h = norm([c.nome, c.classe, c.meccanismo, c.sintesi].join(' '));
        if (T.every((t) => contiene(h, t))) ris.schede.push({ tipo: 'composto', patologia: p.id, patologiaNome: p.nome, nome: Coll.omettiDosi(c.nome), livello: c.livello, testo: Coll.omettiDosi(c.meccanismo) });
      });
      arr(p.meccanismi).forEach((m) => {
        const h = norm([m.nome, m.descrizione].join(' '));
        if (T.every((t) => contiene(h, t))) ris.schede.push({ tipo: 'meccanismo', patologia: p.id, patologiaNome: p.nome, nome: Coll.omettiDosi(m.nome), testo: Coll.omettiDosi(m.descrizione) });
      });
    });
    ris.schede = ris.schede.slice(0, 30);
    // Fonti collegate: mai le voci di sola sicurezza.
    arr(voci).forEach((v) => {
      if (!v || Coll.soloSicurezza(v)) return;
      const h = norm([v.nome, arr(v.meccanismi).map((m) => (m && m.testo) || '').join(' '), arr(v.composti).map((c) => c && c.nome).join(' ')].join(' '));
      if (T.every((t) => contiene(h, t))) ris.voci.push({ id: v.id, nome: v.nome, fonte: v.fonte });
    });
    ris.voci = ris.voci.slice(0, 30);
    return ris;
  }

  /** Schede patologia che nominano una molecola (per nome o sinonimo): collegamento automatico. */
  function schedePerMolecola(m, schede) {
    const nomi = [m.nome].concat(arr(m.sinonimi)).map(norm).filter((n) => n.length >= 5);
    const out = [];
    arr(schede).forEach((p) => {
      if (!p) return;
      if (arr(p.composti).some((c) => { const h = norm(c.nome); return nomi.some((n) => h.indexOf(n) >= 0 || (h.length >= 5 && n.indexOf(h) >= 0)); })) out.push({ id: p.id, nome: p.nome });
    });
    return out;
  }

  // ---------- Importazione del risultato elaborato in sessione ----------
  const ESEMPIO = {
    formato: FORMATO,
    bersagli: [{
      nome: 'Nome del bersaglio', gene: 'SIMBOLO', uniprot: '', chembl: '', sinonimi: ['sinonimo'], tipo: 'enzima | recettore | via di segnale…', via: 'via o processo biologico', ruolo: 'ruolo del bersaglio, con fonte',
      molecole: [{ nome: 'Nome molecola', sinonimi: [], chembl: '', azione: 'inibitore | agonista | modulatore…', stato: 'approvato | sperimentale | preclinico | tradizionale', tipo: 'farmaco | sperimentale | naturale', classe: 'classe', note: 'senza dosi', avvisi: 'sicurezza, se documentata',
        fonti: [{ tipo: 'PMID | DOI | ChEMBL | UniProt | Altro (con url https)', rif: 'identificativo nel formato del tipo (PMID solo cifre, DOI 10.xxxx/…, CHEMBL123…)', titolo: 'titolo', anno: 'AAAA', url: 'https://…' }] }],
      lacune: 'che cosa non è stato possibile verificare', fonti: [{ tipo: 'ChEMBL | UniProt | PMID', rif: 'identificativo', titolo: 'titolo della scheda o dell\'articolo', anno: 'AAAA', url: 'https://…' }]
    }]
  };

  const slug = (s) => norm(s).replace(/ /g, '-').slice(0, 60) || 'bersaglio';
  /** «farmaco» resta tale solo se lo stato dice chiaramente che è approvato (fase 4); in ogni altro caso la molecola è «sperimentale». «naturale» resta. */
  const NEGATO = /\b(non|not|un|dis|pre)[\s-]*approv|attesa|pending|ritirat|withdrawn|revocat|revoked|sospes|suspended/i;
  const POSITIVO = /\bapprovat[oaie]\b|\bapproved\b|fase\s*(4|iv)\b|phase\s*(4|iv)\b/i;
  const eApprovato = (stato) => !NEGATO.test(String(stato)) && POSITIVO.test(String(stato));
  const tipoPrudente = (tipo, stato) => (tipo === 'naturale' ? 'naturale' : tipo === 'farmaco' && eApprovato(stato) ? 'farmaco' : 'sperimentale');
  const RIF = { PMID: /^\d{1,9}$/, DOI: /^10\.\d{4,9}\/\S+$/, CHEMBL: /^CHEMBL\d+$/, UNIPROT: /^[A-Z0-9]{6,10}$/ };
  /** Una fonte vale solo con un identificativo nel formato del suo tipo, oppure (altri tipi) con un indirizzo https. */
  const fonteValida = (f) => {
    if (!f || typeof f !== 'object') return null;
    const tipo = txt(f.tipo, 20), rif = tx(f.rif, 120), u = Coll.urlSicuro(txt(f.url, 400));
    const o = { tipo: tipo, rif: rif, titolo: tx(f.titolo, 300), anno: txt(String(f.anno == null ? '' : f.anno), 12) };
    if (!o.tipo || !o.rif || !o.titolo) return null;
    const re = RIF[tipo.toUpperCase()];
    if (re ? !re.test(rif) : !u) return null;
    // Il link nasce dall'identificativo, non dall'indirizzo fornito: testo e destinazione coincidono.
    const T = tipo.toUpperCase();
    if (T === 'PMID' || T === 'DOI') return o;
    if (T === 'UNIPROT') o.url = 'https://www.uniprot.org/uniprotkb/' + encodeURIComponent(rif) + '/entry';
    else if (T === 'CHEMBL') o.url = 'https://www.ebi.ac.uk/chembl/g/#search_results/all/query=' + encodeURIComponent(rif);
    else if (u) o.url = u;
    return o;
  };

  /** Valida e ripulisce un risultato incollato. Mai fidarsi del contenuto: solo campi noti, testo semplice, dosi omesse, https. */
  function validaBersagli(json) {
    const errori = [];
    if (!json || typeof json !== 'object' || json.formato !== FORMATO) return { ok: false, errori: ['formato non riconosciuto: atteso "' + FORMATO + '"'], bersagli: [] };
    const out = [];
    arr(json.bersagli).slice(0, 50).forEach((b, i) => {
      if (!b || typeof b !== 'object' || !txt(b.nome, 120)) { errori.push('bersaglio ' + (i + 1) + ': nome mancante'); return; }
      if (/^nome del bersaglio$/i.test(txt(b.nome, 120))) { errori.push('esempio non compilato: sostituisci i segnaposto'); return; }
      const bfonti = arr(b.fonti).slice(0, 10).map(fonteValida).filter(Boolean);
      if (!bfonti.length) { errori.push(txt(b.nome, 60) + ': scartato (il bersaglio non ha una fonte valida)'); return; }
      const mol = [];
      arr(b.molecole).slice(0, 100).forEach((m, j) => {
        const nome = m && tx(m.nome, 160);
        if (!nome) { errori.push(txt(b.nome, 60) + ', molecola ' + (j + 1) + ': nome mancante'); return; }
        if (Coll.soloSicurezza({ nome: nome, nome_scientifico: '', slug: '', composti: arr(m.sinonimi).map((s) => ({ nome: txt(s, 120) })) })) { errori.push(nome + ': scartata (sostanza tossica o psicoattiva: solo informazione di sicurezza)'); return; }
        const fonti = arr(m.fonti).slice(0, 10).map(fonteValida).filter(Boolean);
        if (!fonti.length) { errori.push(nome + ': scartata (nessuna fonte valida)'); return; }
        const o = { nome: Coll.omettiDosi(nome), sinonimi: arr(m.sinonimi).slice(0, 20).map((s) => tx(s, 120)).filter(Boolean), chembl: txt(m.chembl, 30), azione: tx(m.azione, 80), stato: tx(m.stato, 120), tipo: tipoPrudente(txt(m.tipo, 40), tx(m.stato, 120)), classe: tx(m.classe, 120),
          note: tx(m.note, 700), avvisi: tx(m.avvisi, 500), fonti: fonti };
        mol.push(o);
      });
      if (!mol.length) { errori.push(txt(b.nome, 60) + ': scartato (nessuna molecola valida)'); return; }
      out.push({ id: 'imp-' + slug(b.nome), nome: tx(b.nome, 120), gene: txt(b.gene, 40), uniprot: txt(b.uniprot, 20), chembl: txt(b.chembl, 30), sinonimi: arr(b.sinonimi).slice(0, 30).map((s) => tx(s, 120)).filter(Boolean),
        tipo: tx(b.tipo, 160), via: tx(b.via, 240), ruolo: tx(b.ruolo, 700), lacune: tx(b.lacune, 700), molecole: mol, fonti: bfonti,
        importato: true, verificato_da_galenica: false });
    });
    return { ok: out.length > 0, errori: errori, bersagli: out };
  }

  // ---------- Ricerca da preparare per la sessione ----------
  const BANCHE = [
    ['PubMed', (q) => 'https://pubmed.ncbi.nlm.nih.gov/?term=' + q],
    ['ChEMBL', (q) => 'https://www.ebi.ac.uk/chembl/g/#search_results/all/query=' + q],
    ['UniProt', (q) => 'https://www.uniprot.org/uniprotkb?query=' + q],
    ['Open Targets', (q) => 'https://platform.opentargets.org/search?q=' + q],
    ['PubChem', (q) => 'https://pubchem.ncbi.nlm.nih.gov/#query=' + q],
    ['DrugBank', (q) => 'https://go.drugbank.com/unearth/q?searcher=drugs&query=' + q]
  ];

  /** Testo da incollare in sessione + link di ricerca nelle banche dati (non verificati dalla piattaforma). */
  function preparaRicerca(q, opzioni) {
    const dom = txt(q, 200).replace(/["«»]/g, "'");
    const ctx = txt(opzioni && opzioni.contesto, 300).replace(/["«»]/g, "'");
    const enc = encodeURIComponent(dom);
    const testo = [
      'RICERCA PER BERSAGLIO – Piattaforma Galenica',
      'Bersaglio o meccanismo: «' + dom + '»' + (ctx ? '\nContesto: ' + ctx : ''),
      '',
      'Che cosa fare:',
      '1. Identifica il bersaglio (nome ufficiale, gene, UniProt, ChEMBL) e il processo biologico in cui agisce.',
      '2. Elenca le molecole e i farmaci che agiscono su di esso: approvati, in sperimentazione clinica, candidati preclinici e prodotti naturali. Per ognuno: tipo di azione (inibitore, agonista, modulatore…), stato di sviluppo e classe.',
      '3. Per ogni molecola cita almeno una fonte verificabile (PMID, DOI o scheda di banca dati con il suo identificativo). Senza fonte non inserire la molecola.',
      '4. Consulta: ChEMBL, IUPHAR/BPS Guide to Pharmacology, DrugBank, UniProt, Open Targets, PubChem, PubMed; Embase e Cochrane se accessibili.',
      '5. Segnala nelle lacune ciò che non hai potuto verificare.',
      '',
      'Regole: nessuna dose (non vengono caricate); i dati preclinici vanno etichettati come tali (tipo «sperimentale» o «naturale»); l’omeopatia è evidenza contesa; le sostanze tossiche o psicoattive solo come informazione di sicurezza; nessuna raccomandazione terapeutica e nessun livello di evidenza A–E (restano nelle schede patologia); ogni fonte con identificativo verificabile (PMID, DOI, ChEMBL, UniProt) o indirizzo https.',
      '',
      'Che cosa fare del risultato:',
      'A. Se questa sessione ha il repository GalenicPlatform: inserisci il risultato direttamente nel catalogo `data/bersagli.json` (voce con «id» in minuscolo, stesse regole e stesso formato delle voci esistenti, link delle schede ChEMBL/UniProt nel campo «url»; se il bersaglio c’è già, aggiungi le molecole nuove senza duplicati). Poi esegui `node tests/test-collegamenti.js` e `node tests/e2e.js <porta>`, correggi gli errori, fai il commit sul ramo di lavoro e dimmi che cosa hai aggiunto e che cosa manca. Non aprire una PR se non te lo chiedo.',
      'B. Se non hai accesso al repository: rispondi con un JSON nel formato «' + FORMATO + '», da incollare nella scheda «Carica il risultato» della piattaforma:',
      JSON.stringify(ESEMPIO, null, 1)
    ].join('\n');
    return { testo: testo, link: BANCHE.map((b) => ({ nome: b[0], url: b[1](enc) })) };
  }

  /** Ripassa una voce già salvata dal dispositivo dalle stesse regole del caricamento (null se non più valida). */
  const ripulisci = (b) => { const r = validaBersagli({ formato: FORMATO, bersagli: [b] }); return r.ok ? r.bersagli[0] : null; };


  const urlFonte = (f) => Coll.urlSicuro(f && f.url) || (f && f.tipo === 'PMID' ? 'https://pubmed.ncbi.nlm.nih.gov/' + encodeURIComponent(f.rif) : f && f.tipo === 'DOI' ? 'https://doi.org/' + encodeURI(f.rif) : '');
  const rigaFonte = (f) => [f.tipo, f.rif].filter(Boolean).join(' ') + ' - ' + (f.titolo || '') + (f.anno ? ' (' + f.anno + ')' : '') + (urlFonte(f) ? ' - ' + urlFonte(f) : '');

  /** Documento (elenco di blocchi per Pdf.crea) con i risultati di una o più ricerche.
      elenco: [{ q, ris }] dove ris è il risultato di cerca(); opz: { avviso, data }. Solo testo già ripulito: nessuna dose. */
  function documentoRicerche(elenco, opz) {
    opz = opz || {};
    const B = [{ t: 'h1', testo: 'Piattaforma Galenica - Ricerca per bersaglio o meccanismo' }];
    B.push({ t: 'p', testo: 'Data: ' + txt(opz.data, 40) + ' - Ricerche incluse: ' + arr(elenco).length });
    B.push({ t: 'avviso', testo: 'Strumento di ricerca e studio, non una prescrizione né una raccomandazione terapeutica. Il catalogo indica quali molecole agiscono sul bersaglio, non se siano utili, sicure o oggi autorizzate. Dati sperimentali, preclinici o naturali: efficacia e sicurezza nell\'uomo non dimostrate. Controllare sempre le fonti citate.' });
    if (opz.avviso) B.push({ t: 'p', testo: txt(opz.avviso, 800) });
    arr(elenco).forEach((e, i) => {
      if (!e || typeof e !== 'object') return;
      const ris = e.ris || { bersagli: [], schede: [], voci: [] };
      B.push({ t: 'h2', testo: (i + 1) + '. Ricerca: ' + txt(e.q, 200) });
      if (!arr(ris.bersagli).length) B.push({ t: 'p', testo: 'Nessun bersaglio catalogato corrisponde. Usare «Prepara la ricerca per la sessione» e caricare il risultato.' });
      arr(ris.bersagli).forEach((r) => {
        const b = r.bersaglio || {};
        B.push({ t: 'h3', testo: txt(b.nome, 200) + (b.gene ? ' (gene ' + txt(b.gene, 40) + ')' : '') });
        if (b.importato) B.push({ t: 'avviso', testo: 'Risultato caricato dalla sessione: non verificato dalla piattaforma. Controllare le fonti.' });
        const ids = [b.uniprot && 'UniProt ' + b.uniprot, b.chembl && 'ChEMBL ' + b.chembl].filter(Boolean).join(' - ');
        if (ids) B.push({ t: 'p', testo: ids });
        if (b.tipo) B.push({ t: 'p', testo: 'Tipo: ' + txt(b.tipo, 400) });
        if (b.via) B.push({ t: 'p', testo: 'Via o processo: ' + txt(b.via, 400) });
        if (b.ruolo) B.push({ t: 'p', testo: txt(b.ruolo, 1500) });
        arr(b.fonti).forEach((f) => { if (f && typeof f === 'object') B.push({ t: 'li', testo: 'Fonte: ' + rigaFonte(f) }); });
        B.push({ t: 'p', testo: 'Molecole e farmaci che agiscono su questo bersaglio (' + arr(b.molecole).length + '):' });
        arr(b.molecole).filter((m) => m && typeof m === 'object').forEach((m) => {
          const sp = m.tipo !== 'farmaco' || !eApprovato(m.stato);
          B.push({ t: 'sp' });
          B.push({ t: 'h3', testo: txt(m.nome, 200) });
          B.push({ t: 'p', testo: [m.azione && 'Azione: ' + m.azione, m.stato && 'Stato: ' + m.stato, m.classe && 'Classe: ' + m.classe, m.chembl && 'ChEMBL ' + m.chembl].filter(Boolean).map((x) => txt(x, 300)).join(' - ') });
          if (sp) B.push({ t: 'avviso', testo: (m.tipo === 'naturale' ? 'Prodotto naturale: ' : '') + 'dati sperimentali o preclinici: efficacia e sicurezza nell\'uomo non dimostrate.' });
          if (m.note) B.push({ t: 'p', testo: txt(m.note, 1500) });
          if (m.avvisi) B.push({ t: 'avviso', testo: txt(m.avvisi, 800) });
          arr(m.fonti).forEach((f) => { if (f && typeof f === 'object') B.push({ t: 'li', testo: 'Fonte: ' + rigaFonte(f) }); });
        });
        if (b.lacune) B.push({ t: 'p', testo: 'Lacune e limiti: ' + txt(b.lacune, 1500) });
        B.push({ t: 'sp' });
      });
      if (arr(ris.schede).length) {
        B.push({ t: 'h3', testo: 'Nelle schede patologia (corrispondenza testuale, non una mappa dei bersagli)' });
        arr(ris.schede).forEach((s) => B.push({ t: 'li', testo: txt(s.nome, 200) + ' - ' + txt(s.tipo, 40) + ' - ' + txt(s.patologiaNome, 200) }));
      }
      if (arr(ris.voci).length) {
        B.push({ t: 'h3', testo: 'Nelle fonti collegate' });
        arr(ris.voci).forEach((v) => B.push({ t: 'li', testo: txt(v.nome, 200) + ' - ' + txt(v.fonte, 200) }));
      }
    });
    return B;
  }

  const Bers = { FORMATO, documentoRicerche, eApprovato, ripulisci, ESEMPIO, norm, cerca, schedePerMolecola, validaBersagli, preparaRicerca };
  if (typeof module !== 'undefined' && module.exports) module.exports = Bers;
  else root.Bers = Bers;
})(typeof window !== 'undefined' ? window : globalThis);
