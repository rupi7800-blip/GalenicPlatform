/* Collegamenti ad altre piattaforme e database (Manuale di Micologia, link, JSON importabili).
   Logica pura: funziona sia nel browser (globale `Coll`) sia in Node (module.exports). */
(function (root) {
  'use strict';

  // Livelli di evidenza del Manuale di Micologia -> livelli della piattaforma Galenica (A-E).
  const LIVELLI_MANUALE = {
    'tradizionale': 'D',
    'preclinica': 'C',
    'clinica-preliminare': 'B',
    'clinica-moderata': 'B',
    'clinica-solida': 'A'
  };

  // Schede che il Manuale tratta solo come sicurezza/normativa, senza indicazioni d'uso (README del Manuale).
  const SOLO_SICUREZZA_NOTI = ['amanita-muscaria', 'psilocybe-cubensis'];

  // Elenco prudenziale (non esaustivo) di generi/specie tossici o psicoattivi: valgono anche per i dati importati.
  const PATTERN_SOLO_SICUREZZA = /amanita\s+(muscaria|phalloides|pantherina|virosa|verna|regalis)|psilocybe|panaeolus|conocybe|galerina\s+marginata|cortinarius\s+(orellanus|rubellus|speciosissimus)|gyromitra|inocybe|clitocybe\s+(rivulosa|dealbata)|lepiota\s+(brunneoincarnata|helveola)|\bamanita\b|\bgalerina\b|\bcortinarius\b|muscimol|ibotenic|ibotenico|psilocib|psilocin|amatossin|amanitin|orellanin|giromitrin|gyromitrin/i;

  const arr = (x) => (Array.isArray(x) ? x : []);
  const txt = (x) => (typeof x === 'string' ? x : '');

  /** True se la voce non deve mai entrare nel laboratorio: flag della fonte, elenco noto o nome in elenco prudenziale. */
  function soloSicurezza(v) {
    if (!v || typeof v !== 'object') return true;
    if (v.solo_sicurezza === true) return true;
    if (v.fonti_citate && typeof v.fonti_citate === 'object' && Object.keys(v.fonti_citate).length === 0 && v.fonte !== 'galenica') return true;
    if (SOLO_SICUREZZA_NOTI.indexOf(v.slug) >= 0) return true;
    return PATTERN_SOLO_SICUREZZA.test([v.nome, v.nome_scientifico, v.slug].concat(arr(v.composti).map((x) => x && x.nome)).map(txt).join(' '));
  }

  /** Sostituisce dosi e quantità (mg, µg, g, ml, /kg, /die) con un segnaposto: il dossier non riporta dosi. */
  function omettiDosi(s) {
    return txt(s).replace(/\d+(?:[.,]\d+)?(?:\s?[-–]\s?\d+(?:[.,]\d+)?)?\s?(?:milligrammi|milligrammo|microgrammi|microgrammo|grammi|grammo|chilogrammi|chilogrammo|millilitri|millilitro|litri|litro|mg|µg|ug|mcg|g|kg|ml|mL|l|IU|UI|%|gocce|goccia|capsule|capsula|compresse|compressa|cucchiai|cucchiaini|cucchiaio|cucchiaino|bustine|bustina)(?:\s?\/\s?(?:kg|die|giorno|day|d|ml|mL|l|g))*(?![\wàèéìòù])/gi, '[dose omessa]');
  }


  // ---------- Dosi documentate e proposte automatiche ----------
  const RE_DOSE = /\d+(?:[.,]\d+)?(?:\s?[-–]\s?\d+(?:[.,]\d+)?)?\s?(?:mg|µg|ug|mcg|g|ml|mL)(?:\s?\/\s?(?:kg|die|giorno|d|settimana))*(?![\wàèéìòù])/gi;

  /** Dosi con fonte. Mai calcolate: solo dichiarate (dosi_documentate) o riportate nel testo di un'evidenza che cita fonti. */
  function dosiDocumentate(v) {
    const out = [];
    if (!v || typeof v !== 'object' || soloSicurezza(v)) return out;
    arr(v.dosi_documentate).forEach((d) => {
      if (d && txt(d.testo) && arr(d.fonti).length) out.push({ testo: txt(d.testo), popolazione: txt(d.popolazione) || 'non specificata', indicazione: txt(d.indicazione), fonti: arr(d.fonti).map(txt) });
    });
    if (!out.length) {
      // Solo studi preclinici (livello C) con una sola fonte: dato dichiarato non trasferibile all'uomo.
      arr(v.evidenze).forEach((e) => {
        if (!e || e.livello !== 'C' || arr(e.fonti).length !== 1) return;
        (txt(e.sintesi).match(RE_DOSE) || []).forEach((x) => out.push({
          testo: x.trim(), popolazione: 'studio preclinico (animale o in vitro): non trasferibile all\'uomo', indicazione: txt(e.area), fonti: arr(e.fonti).map(txt)
        }));
      });
    }
    const fc = v.fonti_citate || {}, viste = {};
    return out.filter((d) => d.fonti.every((id) => fc[id])).filter((d) => (viste[d.testo] ? false : (viste[d.testo] = true)));
  }

  /** Testo leggibile di una dose con le fonti risolte (PMID/DOI/titolo). */
  function descriviDose(v, d) {
    const fc = (v && v.fonti_citate) || {};
    const rif = d.fonti.map((id) => { const f = fc[id]; return f ? (f.pmid ? 'PMID ' + f.pmid : f.doi ? 'DOI ' + f.doi : txt(f.citazione).slice(0, 60)) : id; });
    return 'Dose studiata' + (d.indicazione ? ' per ' + d.indicazione : '') + ': ' + d.testo + ' – ' + d.popolazione + ' – fonti: ' + rif.join(', ') + '. Non è una raccomandazione.';
  }

  const PESO_LIVELLO = { A: 5, B: 4, C: 2, D: 1, E: 0.5 };
  const miglioreLivello = (liv) => liv.sort()[0] || 'C';

  /** Rilevanza di una voce per una patologia: confronto a prefissi con i termini di ricerca. */
  function rilevanza(v, termini) {
    const evs = arr(v.evidenze).filter((e) => e && typeof e === 'object').filter((e) => {
      const t = (txt(e.area) + ' ' + txt(e.sintesi)).toLowerCase();
      return arr(termini).some((k) => t.indexOf(txt(k).toLowerCase()) >= 0);
    });
    return evs;
  }

  /**
   * Propone composizioni confrontando le voci disponibili. Non calcola dosi: riporta solo quelle documentate.
   * candidati: voci già normalizzate (di una patologia o importate). patologia: { nome, termini_ricerca }.
   */
  function proponiComposizioni(patologia, candidati) {
    const termini = arr(patologia && patologia.termini_ricerca);
    const esclusi = [], valutati = [];
    arr(candidati).forEach((v) => {
      if (!v || typeof v !== 'object') return;
      if (soloSicurezza(v)) { esclusi.push({ nome: txt(v.nome), motivo: 'scheda di sola sicurezza o senza fonti' }); return; }
      if (!txt(v.nome)) return;
      if (txt(v.escludi_proposte)) { esclusi.push({ nome: txt(v.nome), motivo: txt(v.escludi_proposte) }); return; }
      if (/omeopat|homeopath/i.test([v.nome, v.categoria, v.slug].map(txt).join(' '))) { esclusi.push({ nome: txt(v.nome), motivo: 'omeopatia: evidenza contesa, non inserita nelle proposte' }); return; }
      if (!riepilogoVoce(v).fonti_totali) { esclusi.push({ nome: txt(v.nome), motivo: 'senza fonti citate' }); return; }
      const propria = v.fonte === 'galenica';
      const evs = propria ? arr(v.evidenze).filter((e) => e && typeof e === 'object') : rilevanza(v, termini);
      if (!evs.length) return;
      const liv = miglioreLivello(evs.map((e) => e.livello));
      if (liv === 'E') { esclusi.push({ nome: txt(v.nome), motivo: 'omeopatia: evidenza contesa, non inserita nelle proposte' }); return; }
      const r = riepilogoVoce(v);
      const punteggio = PESO_LIVELLO[liv] + Math.min(evs.length, 3) * 0.4 + (r.fonti_totali ? Math.max(0, 1 - r.fonti_da_verificare / r.fonti_totali) : 0);
      valutati.push({
        voce: v, nome: txt(v.nome), livello: liv, punteggio, classe: (txt(v.gruppo_alternative) || (propria ? (txt(v.categoria) || txt(v.nome)) : txt(v.nome))).toLowerCase(), gruppo: txt(v.gruppo_alternative),
        origine: propria ? 'scheda della piattaforma' : 'fonte collegata ' + txt(v.fonte),
        motivi: ['migliore livello di evidenza ' + liv + ' per questo obiettivo', evs.length + ' evidenza/e pertinenti', r.fonti_totali + ' fonti, ' + r.fonti_da_verificare + ' da verificare']
          .concat(arr(v.meccanismi).filter((m) => m && typeof m === 'object').slice(0, 1).map((m) => 'meccanismo: ' + txt(m.testo).slice(0, 160))),
        dosi: dosiDocumentate(v).map((d) => descriviDose(v, d)),
        sicurezza: txt(v.sicurezza && v.sicurezza.sintesi) || 'non indicata: principio di precauzione',
        avviso_tossicita: /tossic|finestra terapeutica stretta|epatotossic|neurotossic|neutropenia|leucopenia|trombocitopenia/i.test(txt(v.sicurezza && v.sicurezza.sintesi)),
        interazioni: arr(v.sicurezza && v.sicurezza.interazioni).map((x) => txt(x && x.testo)).filter(Boolean)
      });
    });
    valutati.sort((a, b) => b.punteggio - a.punteggio);
    const alternativeDi = (c) => c.gruppo ? valutati.filter((x) => x.gruppo === c.gruppo && x !== c).map((x) => x.nome) : [];
    const distinti = (lista, n) => { const usate = {}, out = []; lista.forEach((c) => { if (out.length < n && !usate[c.classe]) { usate[c.classe] = true; out.push(c); } }); return out; };
    const clinici = distinti(valutati.filter((c) => c.livello === 'A' || c.livello === 'B'), 3);
    const preclinici = distinti(valutati.filter((c) => c.livello === 'C' || c.livello === 'D'), 3);
    const nuovi = distinti(valutati.filter((c) => (c.livello === 'C' || c.livello === 'D')).sort((a, b) => (b.voce.fonte !== 'galenica') - (a.voce.fonte !== 'galenica') || b.punteggio - a.punteggio), 4);
    const proposte = [];
    const mk = (titolo, tipo, comp, ruoli) => {
      if (!comp.length) return;
      const interazioniSegnalate = [];
      comp.forEach((a) => comp.forEach((b) => { if (a !== b && a.interazioni.some((t) => t.toLowerCase().indexOf(b.nome.toLowerCase().split(/[ (]/)[0]) >= 0)) interazioniSegnalate.push(a.nome + ' ↔ ' + b.nome + ': citata nelle interazioni di ' + a.nome); }));
      proposte.push({
        titolo, tipo, componenti: comp.map((c) => Object.assign({ ruolo: ruoli(c), alternative: alternativeDi(c) }, c)),
        interazioni_segnalate: interazioniSegnalate,
        avvisi: ['Non assumere nessun componente di propria iniziativa: i farmaci elencati richiedono prescrizione e controllo specialistico.', 'IPOTESI DI RICERCA NON VALIDATA: costruita automaticamente confrontando le fonti disponibili, non è una terapia né una prescrizione.',
          'Le dosi, quando presenti, sono quelle studiate nelle fonti citate (con popolazione): non sono raccomandazioni e non vanno sommate o trasferite ad altre popolazioni.',
          'Se compare un gruppo di alternative per sottotipo o per classe, la scelta dipende dal caso clinico (per esempio il sottotipo del tumore) e spetta allo specialista: la proposta non la conosce.',
          'I componenti con «alternative» non vanno associati agli altri dello stesso gruppo: sono opzioni equivalenti secondo le fonti, ne serve una sola.',
          'Interazioni tra i componenti non valutate dalle fonti, salvo quelle segnalate: da verificare con medico o farmacista.']
      });
    };
    mk('Base clinica documentata', 'clinica', clinici, (c) => 'ancora clinica (livello ' + c.livello + ')');
    mk('Base clinica più candidati preclinici', 'mista', clinici.concat(preclinici), (c) => (c.livello === 'A' || c.livello === 'B') ? 'ancora clinica (livello ' + c.livello + ')' : 'candidato da studiare (livello ' + c.livello + ', non provato nell\'uomo)');
    mk('Esplorazione per nuovi composti', 'ricerca', nuovi, (c) => 'candidato da studiare (livello ' + c.livello + ')');
    return { proposte, esclusi, valutati: valutati.length };
  }

  /** Accetta solo indirizzi https (niente javascript:, data:, http:). */
  function urlSicuro(u) {
    try {
      const x = new URL(String(u));
      return x.protocol === 'https:' ? x.href : '';
    } catch (e) { return ''; }
  }

  /** Trasforma una scheda specie + registro fonti del Manuale nel formato standard "voce". */
  function normalizzaManuale(specie, fontiTutte, opzioni) {
    const o = opzioni || {};
    const idFonte = o.idFonte || 'manuale-micologia';
    const mappaFonti = {};
    arr(fontiTutte).forEach((f) => { if (f && f.id) mappaFonti[f.id] = f; });
    const usate = {};
    const rif = (ids) => arr(ids).map((id) => {
      const f = mappaFonti[id];
      usate[id] = f
        ? { citazione: txt(f.citazione), anno: txt(f.anno), tipo: txt(f.tipo), pmid: txt(f.pmid), doi: txt(f.doi), url: urlSicuro(f.url), verifica: txt(f.verifica) || 'da-verificare', nota: txt(f.nota) }
        : { citazione: 'Fonte "' + id + '" non trovata nel registro del Manuale', anno: '', tipo: '', pmid: '', doi: '', url: '', verifica: 'da-verificare', nota: '' };
      return id;
    });
    const ric = specie.ricerca || {};
    const sic = specie.sicurezza || {};
    const tradizioni = arr(specie.tradizioni).map((t) => ({
      tradizione: txt(t.tradizione), sintesi: txt(t.sintesi),
      usi: arr(t.usi).map((u) => ({ uso: txt(u.uso), aree: arr(u.aree), fonti: rif(u.fonti) }))
    }));
    const evidenze = arr(ric.evidenzePerArea).map((e) => ({
      area: txt(e.area), livello: LIVELLI_MANUALE[e.livello] || 'C', livello_originale: txt(e.livello),
      sintesi: txt(e.sintesi), fonti: rif(e.fonti)
    }));
    const voce = {
      id: idFonte + ':' + specie.slug,
      fonte: idFonte,
      slug: specie.slug,
      nome: arr(specie.nomiComuni && specie.nomiComuni.it)[0] || specie.nomeScientifico,
      nome_scientifico: txt(specie.nomeScientifico),
      categoria: 'fungo',
      famiglia: txt(specie.famiglia),
      sintesi: txt(specie.sintesi),
      parti_usate: arr(specie.partiUsate).map((p) => ({ parte: txt(p.parte), nota: txt(p.nota) })),
      forme: arr(specie.forme),
      composti: arr(ric.composti).map((c) => ({ nome: txt(c.nome), classe: txt(c.classe), note: txt(c.note), fonti: rif(c.fonti) })),
      meccanismi: arr(ric.meccanismi).map((m) => ({ testo: txt(m.testo), fonti: rif(m.fonti) })),
      evidenze: evidenze,
      tradizioni: tradizioni,
      sicurezza: {
        sintesi: txt(sic.sintesi),
        controindicazioni: arr(sic.controindicazioni).map((c) => ({ testo: txt(c.testo), fonti: rif(c.fonti) })),
        interazioni: arr(sic.interazioni).map((c) => ({ tipo: txt(c.tipo), testo: txt(c.testo), fonti: rif(c.fonti) })),
        effetti_avversi: arr(sic.effettiAvversi).map((c) => ({ testo: txt(c.testo), fonti: rif(c.fonti) })),
        note: txt(sic.note)
      },
      lacune: arr(specie.lacune).map(txt),
      limiti: arr(ric.limiti).map(txt),
      fonti_citate: usate,
      origine_url: o.baseUrl ? o.baseUrl + specie.slug + '.json' : '',
      solo_sicurezza: false,
      verificato_da_galenica: false
    };
    voce.solo_sicurezza = soloSicurezza(voce) || (tradizioni.length === 0 && evidenze.length === 0);
    return voce;
  }

  /** Valida un file importato dal formato "galenica-import v1". Non fidarsi del contenuto: tutto è ricontrollato. */
  function validaImport(json) {
    const errori = [];
    if (!json || typeof json !== 'object') return { ok: false, errori: ['Il file non è un oggetto JSON'], voci: [], fonte: null };
    if (json.formato !== 'galenica-import-v1') errori.push('Campo "formato" mancante o diverso da "galenica-import-v1"');
    const f = json.fonte || {};
    if (!txt(f.nome)) errori.push('fonte.nome mancante');
    if (f.url && !urlSicuro(f.url)) errori.push('fonte.url deve essere un indirizzo https');
    const fatali = errori.length;
    const voci = [];
    arr(json.voci).forEach((v, i) => {
      const e = (m) => errori.push('voce ' + (i + 1) + ' (' + (txt(v && v.nome) || 's.n.') + '): ' + m);
      if (!v || !txt(v.nome)) return e('nome mancante');
      const fonti = arr(v.fonti).filter((x) => x && (txt(x.rif) || txt(x.titolo) || urlSicuro(x.url)));
      if (!fonti.length) return e('nessuna fonte: la voce è scartata');
      const livello = ['A', 'B', 'C', 'D', 'E'].indexOf(v.livello) >= 0 ? v.livello : 'C';
      voci.push({
        id: txt(f.id || 'import') + ':' + (txt(v.id) || i),
        fonte: txt(f.id || 'import'), nome: txt(v.nome), nome_scientifico: txt(v.nome_scientifico),
        categoria: txt(v.categoria) || 'altro', sintesi: txt(v.sintesi),
        parti_usate: [], forme: arr(v.forme).map(txt),
        composti: arr(v.principi_attivi).map((n) => ({ nome: txt(typeof n === 'string' ? n : n && n.nome), classe: '', note: '', fonti: [] })),
        meccanismi: arr(v.meccanismi).map((m) => ({ testo: txt(typeof m === 'string' ? m : m && m.testo), fonti: [] })),
        evidenze: [{ area: txt(v.area) || 'generale', livello: livello, livello_originale: txt(v.livello), sintesi: txt(v.sintesi_evidenza), fonti: fonti.map((x, k) => 'r' + k) }],
        tradizioni: [],
        sicurezza: { sintesi: txt(v.tossicita) || 'Non indicata dalla fonte importata: principio di precauzione.', controindicazioni: [], interazioni: [], effetti_avversi: [], note: '' },
        lacune: arr(v.lacune).map(txt), limiti: [],
        fonti_citate: fonti.reduce((acc, x, k) => { acc['r' + k] = { citazione: txt(x.titolo), anno: txt(x.anno), tipo: txt(x.tipo), pmid: txt(x.tipo) === 'PMID' ? txt(x.rif) : '', doi: txt(x.tipo) === 'DOI' ? txt(x.rif) : '', url: urlSicuro(x.url), verifica: 'da-verificare', nota: txt(x.rif) }; return acc; }, {}),
        origine_url: urlSicuro(v.url), solo_sicurezza: false, verificato_da_galenica: false
      });
      voci[voci.length - 1].solo_sicurezza = soloSicurezza(Object.assign({}, voci[voci.length - 1], { solo_sicurezza: v.solo_sicurezza === true }));
    });
    if (!voci.length) errori.push('Nessuna voce valida importabile');
    return { ok: fatali === 0 && voci.length > 0, errori: errori, voci: voci, fonte: { id: txt(f.id), nome: txt(f.nome), url: urlSicuro(f.url), licenza: txt(f.licenza) } };
  }

  /** Aggiorna dal sito/repo del Manuale usando l'API pubblica GitHub (fetchFn iniettabile per i test). */
  async function caricaManualeDaRete(cfg, fetchFn) {
    const f = fetchFn || (typeof fetch !== 'undefined' ? fetch : null);
    if (!f) throw new Error('fetch non disponibile');
    const base = cfg.repo_api; // https://api.github.com/repos/<utente>/<repo>/contents/src/data
    const js = async (u) => { const r = await f(u); if (!r.ok) throw new Error('HTTP ' + r.status + ' su ' + u); return r.json(); };
    const lista = await js(base + '/species');
    const fonti = await js(cfg.raw_base + '/fonti.json');
    const voci = [];
    for (const file of arr(lista).filter((x) => x && /\.json$/.test(x.name || ''))) {
      const s = await js(cfg.raw_base + '/species/' + file.name);
      voci.push(normalizzaManuale(s, fonti, { idFonte: cfg.id, baseUrl: cfg.base_url_scheda }));
    }
    return voci;
  }

  /** Riepilogo di una voce per i controlli (tossicità, fonti da verificare, aree). */
  function riepilogoVoce(v) {
    const fonti = Object.keys(v.fonti_citate || {}).map((k) => v.fonti_citate[k]);
    return {
      fonti_totali: fonti.length,
      fonti_da_verificare: fonti.filter((x) => x.verifica !== 'pubmed').length,
      controindicazioni: arr(v.sicurezza && v.sicurezza.controindicazioni).length,
      interazioni_documentate: arr(v.sicurezza && v.sicurezza.interazioni).filter((x) => x.tipo === 'documentata').length,
      effetti_avversi: arr(v.sicurezza && v.sicurezza.effetti_avversi).length,
      aree: arr(v.evidenze).map((e) => e.area + ' (' + e.livello + ')')
    };
  }

  const CONTROLLI = [
    { id: 'identificazione', testo: 'Identificazione certa della specie e del lotto (per i funghi: errori di identificazione possono essere letali)' },
    { id: 'tossicita', testo: 'Tossicità, controindicazioni ed effetti avversi letti per ogni ingrediente' },
    { id: 'interazioni', testo: 'Interazioni con i farmaci dell\'obiettivo (es. terapia oncologica) controllate' },
    { id: 'fonti', testo: 'Fonti "da verificare" chiarite o escluse dal dossier' },
    { id: 'normativa', testo: 'Quadro normativo (farmaco o integratore) verificato con l\'ente competente' },
    { id: 'parere', testo: 'Parere di un professionista (medico, farmacista, tossicologo) richiesto' }
  ];

  /** Dossier di progetto in Markdown. Dosi solo se documentate da fonti citate; nessuna formula di allestimento. */
  function costruisciDossier(progetto, voci, patologia, opzioniDossier) {
    const L = [];
    const data = new Date().toISOString().slice(0, 10);
    L.push('# Dossier di ricerca: ' + omettiDosi(progetto.nome));
    L.push('');
    L.push('> **IPOTESI DI RICERCA NON VALIDATA.** Non è una terapia né una ricetta. Le dosi indicate sono solo quelle riportate dalle fonti citate, con la popolazione studiata: non sono raccomandazioni. Nessun rapporto tra i componenti, nessun metodo di preparazione. Ogni uso su animali o persone richiede laboratori, comitati etici e autorizzazioni.');
    L.push('');
    L.push('- Data: ' + data);
    L.push('- Tipo: ' + (progetto.tipo === 'integratore' ? 'studio per integratore' : 'ricerca per nuovo farmaco'));
    if (patologia) L.push('- Obiettivo: ' + omettiDosi(patologia));
    L.push('');
    L.push('## Ingredienti candidati');
    arr(voci).filter((v) => !soloSicurezza(v)).forEach((v) => {
      const r = riepilogoVoce(v);
      L.push('');
      L.push('### ' + omettiDosi(v.nome) + (v.nome_scientifico ? ' (' + omettiDosi(v.nome_scientifico) + ')' : ''));
      L.push('- Origine: ' + (opzioniDossier && opzioniDossier.nomiFonti && opzioniDossier.nomiFonti[v.fonte] || v.fonte) + (v.origine_url ? ' – ' + v.origine_url : ''));
      L.push('- Evidenze: ' + omettiDosi(r.aree.join('; ') || 'nessuna indicata'));
      L.push('- Sicurezza: ' + omettiDosi(v.sicurezza && v.sicurezza.sintesi || 'non indicata') + ' (controindicazioni: ' + r.controindicazioni + ', interazioni documentate: ' + r.interazioni_documentate + ', effetti avversi: ' + r.effetti_avversi + ')');
      dosiDocumentate(v).forEach((d) => L.push('- ' + descriviDose(v, d)));
      L.push('- Fonti: ' + r.fonti_totali + ', di cui da verificare: ' + r.fonti_da_verificare);
      arr(v.lacune).forEach((l) => L.push('- Lacuna: ' + omettiDosi(l)));
      Object.keys(v.fonti_citate || {}).forEach((k) => {
        const f = v.fonti_citate[k];
        L.push('  - ' + omettiDosi(f.citazione) + (f.pmid ? ' PMID ' + f.pmid : '') + (f.doi ? ' DOI ' + f.doi : '') + ' [' + f.verifica + ']');
      });
    });
    L.push('');
    L.push('## Controlli obbligatori');
    CONTROLLI.forEach((c) => {
      const fatto = progetto.controlli && progetto.controlli[c.id];
      L.push('- [' + (fatto ? 'x' : ' ') + '] ' + c.testo + (fatto ? '' : ' – NON COMPLETATO'));
    });
    L.push('');
    L.push('## Note');
    L.push(omettiDosi(progetto.note) || '(nessuna)');
    return L.join('\n');
  }

  const Coll = { dosiDocumentate, descriviDose, proponiComposizioni, soloSicurezza, omettiDosi, LIVELLI_MANUALE, SOLO_SICUREZZA_NOTI, CONTROLLI, urlSicuro, normalizzaManuale, validaImport, caricaManualeDaRete, riepilogoVoce, costruisciDossier };
  if (typeof module !== 'undefined' && module.exports) module.exports = Coll;
  else root.Coll = Coll;
})(typeof window !== 'undefined' ? window : globalThis);
