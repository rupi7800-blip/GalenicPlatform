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

  /** Dossier di progetto in Markdown. Nessuna dose, nessuna formula di allestimento. */
  function costruisciDossier(progetto, voci, patologia, opzioniDossier) {
    const L = [];
    const data = new Date().toISOString().slice(0, 10);
    L.push('# Dossier di ricerca: ' + omettiDosi(progetto.nome));
    L.push('');
    L.push('> **IPOTESI DI RICERCA NON VALIDATA.** Non è una terapia né una ricetta: nessuna dose, nessun rapporto, nessun metodo di preparazione. Ogni uso su animali o persone richiede laboratori, comitati etici e autorizzazioni.');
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

  const Coll = { soloSicurezza, omettiDosi, LIVELLI_MANUALE, SOLO_SICUREZZA_NOTI, CONTROLLI, urlSicuro, normalizzaManuale, validaImport, caricaManualeDaRete, riepilogoVoce, costruisciDossier };
  if (typeof module !== 'undefined' && module.exports) module.exports = Coll;
  else root.Coll = Coll;
})(typeof window !== 'undefined' ? window : globalThis);
