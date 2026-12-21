/* Interfaccia: fonti collegate (piattaforme, link, JSON importabili) e Laboratorio progetti.
   Dipende da app.js (esc, pill, tutte, lista, app) e da collegamenti.js (Coll). */
(function () {
  'use strict';
  const K_LINK = 'galenica.collegamenti', K_PROG = 'galenica.progetti', K_IMP = 'galenica.import.';
  const lg = (k, d) => {
    const raw = localStorage.getItem(k);
    if (raw === null) return d;
    try { const v = JSON.parse(raw); return v === null || v === undefined ? d : v; }
    catch (e) { try { localStorage.setItem(k + '.corrotto', raw); } catch (x) { /* spazio esaurito */ } return d; }
  };
  const lista_ = (x) => (Array.isArray(x) ? x.filter((e) => e && typeof e === 'object') : []);
  const vocePulita = (v) => Object.assign({ evidenze: [], composti: [], meccanismi: [], tradizioni: [], lacune: [], fonti_citate: {}, parti_usate: [], forme: [], sicurezza: {} }, v, {
    evidenze: lista_(v.evidenze), composti: lista_(v.composti), meccanismi: lista_(v.meccanismi), tradizioni: lista_(v.tradizioni), lacune: Array.isArray(v.lacune) ? v.lacune : [],
    fonti_citate: v.fonti_citate && typeof v.fonti_citate === 'object' ? v.fonti_citate : {}, sicurezza: v.sicurezza && typeof v.sicurezza === 'object' ? v.sicurezza : {},
    solo_sicurezza: Coll.soloSicurezza(v) });
  const progettoPulito = (p) => Object.assign({ nome: 'Progetto', tipo: 'farmaco', obiettivo: '', note: '' }, p, {
    id: String(p.id || rid()), ingredienti: lista_(p.ingredienti).map(vocePulita), controlli: p.controlli && typeof p.controlli === 'object' ? p.controlli : {} });
  const sv = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const rid = () => Math.random().toString(36).slice(2, 9);
  let registro = [], voci = [], vista = 'patologie', fonteSel = '', aperta = '', progSel = '', msg = '';
  let nl = '';

  async function carica() {
    registro = []; voci = [];
    try {
      const r = await (await fetch('data/fonti-collegate.json')).json();
      for (const c of r.collegamenti) {
        registro.push(c);
        try { const s = await (await fetch(c.istantanea)).json(); c._info = s.fonte; voci = voci.concat(lista_(s.voci).map(vocePulita)); } catch (e) { c._errore = 'Istantanea non disponibile (offline o non ancora sincronizzata).'; }
      }
    } catch (e) { /* registro assente */ }
    lista_(lg(K_LINK, [])).filter((l) => typeof l.id === 'string').forEach((l) => {
      registro.push(l);
      if (l.tipo === 'json') voci = voci.concat(lista_(lg(K_IMP + l.id, [])).map(vocePulita));
    });
  }

  const nomeFonte = (id) => { const c = registro.find((x) => x.id === id); return c ? c.nome : id === 'galenica' ? 'Piattaforma Galenica' : id; };
  const origineVoce = (v) => { const c = registro.find((x) => x.id === v.fonte); const i = c && c._info; return esc(nomeFonte(v.fonte)) + (i && i.commit ? ' · commit ' + esc(String(i.commit).slice(0, 7)) : '') + (i && i.data_sincronizzazione ? ' · ' + esc(i.data_sincronizzazione) : ''); };
  const nav = () => document.querySelectorAll('#vie button').forEach((b) => b.classList.toggle('on', b.dataset.vista === vista));
  const pillL = (l) => pill(l);
  const dataN = (n) => (n ? '<span class="pill" style="background:#f87171">' + n + ' fonti da verificare</span>' : '');

  function fontiVoce(v, ids) {
    const a = (Array.isArray(ids) ? ids : []).map((i) => (v.fonti_citate || {})[i]).filter(Boolean);
    if (!a.length) return '<div class="fonti">⚠ Nessuna fonte</div>';
    return '<div class="fonti">Fonti: ' + a.map((f) => {
      const u = f.url || (f.pmid ? 'https://pubmed.ncbi.nlm.nih.gov/' + f.pmid + '/' : f.doi ? 'https://doi.org/' + encodeURI(f.doi) : '');
      const t = esc((f.citazione || '').slice(0, 140)) + (f.pmid ? ' PMID ' + esc(f.pmid) : '') + (f.verifica !== 'pubmed' ? ' [da verificare]' : '');
      return u && Coll.urlSicuro(u) ? '<a href="' + esc(u) + '" target="_blank" rel="noopener">' + t + '</a>' : t;
    }).join(' · ') + '</div>';
  }

  function dettaglio(v) {
    const r = Coll.riepilogoVoce(v), s = v.sicurezza || {};
    let h = '<div class="card"><div>' + esc(v.sintesi) + '</div>';
    if (v.solo_sicurezza) h += '<div class="pre">⚠ Scheda di sola sicurezza o senza uso/evidenze: non si può aggiungere al laboratorio.</div>';
    h += '<h3>Evidenze</h3>' + (v.evidenze || []).map((e) => '<div>' + pillL(e.livello) + ' <b>' + esc(e.area) + '</b> ' + esc(e.sintesi) + fontiVoce(v, e.fonti) + '</div>').join('');
    if ((v.composti || []).length) h += '<h3>Composti</h3>' + v.composti.map((c) => '<div><b>' + esc(c.nome) + '</b> <i>' + esc(c.classe) + '</i> ' + esc(c.note) + fontiVoce(v, c.fonti) + '</div>').join('');
    if ((v.meccanismi || []).length) h += '<h3>Meccanismi</h3>' + v.meccanismi.map((m) => '<div>' + esc(m.testo) + fontiVoce(v, m.fonti) + '</div>').join('');
    if ((v.tradizioni || []).length) h += '<h3>Tradizioni</h3>' + v.tradizioni.map((t) => '<div>' + pillL('D') + ' <b>' + esc(t.tradizione) + '</b> ' + esc(t.sintesi) + '</div>').join('');
    h += '<h3>Sicurezza</h3><div class="pre">' + esc(s.sintesi) + '<br>Controindicazioni: ' + r.controindicazioni + ' · Interazioni documentate: ' + r.interazioni_documentate + ' · Effetti avversi: ' + r.effetti_avversi + '</div>';
    ['controindicazioni', 'interazioni', 'effetti_avversi'].forEach((k) => (Array.isArray(s[k]) ? s[k] : []).forEach((x) => { if (x) h += '<div>' + esc(k.replace('_', ' ')) + ': ' + esc(x.testo) + fontiVoce(v, x.fonti) + '</div>'; }));
    if ((v.lacune || []).length) h += '<h3>Lacune</h3>' + v.lacune.map((l) => '<div>' + esc(l) + '</div>').join('');
    h += '<div class="fonti">Origine: ' + origineVoce(v) + ' · non verificata da Galenica</div>';
    if (v.origine_url && Coll.urlSicuro(v.origine_url)) h += '<div class="fonti">Origine: <a href="' + esc(v.origine_url) + '" target="_blank" rel="noopener">scheda originale</a></div>';
    return h + '</div>';
  }

  function vistaFonti() {
    const q = ($('#q').value || '').toLowerCase();
    let h = '<h2>Fonti collegate</h2><div class="avviso" style="margin-bottom:8px">I dati importati non sono verificati dalla piattaforma: restano segnalati con le loro fonti. Nessun collegamento sostituisce il parere di un professionista.</div>';
    if (msg) h += '<div class="card pre">' + esc(msg) + '</div>';
    h += registro.map((c) => {
      const n = voci.filter((v) => v.fonte === c.id).length;
      return '<div class="card"><b>' + esc(c.nome) + '</b> <i>' + esc(c.tipo) + '</i>' +
        (c._info ? ' <span class="fonti">istantanea del ' + esc(c._info.data_sincronizzazione) + ', commit ' + esc((c._info.commit || '').slice(0, 7)) + '</span>' : '') +
        '<div>' + esc(c.descrizione || c.note || '') + '</div>' + (c._errore ? '<div class="pre">' + esc(c._errore) + '</div>' : '') +
        (c.avvisi || []).map((a) => '<div class="pre">⚠ ' + esc(a) + '</div>').join('') +
        '<div class="fonti">' + n + ' voci · ' + ((c.url_repo || c.url) && Coll.urlSicuro(c.url_repo || c.url) ? '<a href="' + esc(c.url_repo || c.url) + '" target="_blank" rel="noopener">Apri sito/repository</a>' : '') + '</div>' +
        '<button data-az="esplora" data-id="' + esc(c.id) + '">Esplora voci</button> ' +
        (c.adattatore === 'manuale' ? '<button data-az="aggiorna" data-id="' + esc(c.id) + '">Aggiorna da rete</button> ' : '') +
        (c.tipo === 'json' ? '<button data-az="reimporta" data-id="' + esc(c.id) + '">Reimporta</button> ' : '') +
        (c.tipo === 'link' || c.tipo === 'json' ? '<button data-az="rimuovi" data-id="' + esc(c.id) + '">Rimuovi</button>' : '') + '</div>';
    }).join('') || '<div class="card">Nessun collegamento.</div>';
    h += '<div class="card"><h3>Aggiungi un collegamento</h3>' +
      '<input id="nl-nome" placeholder="Nome (es. Rimedia, Drogheria…)" style="margin:2px 0;width:100%"><input id="nl-url" placeholder="https://…" style="margin:2px 0;width:100%">' +
      '<select id="nl-tipo" style="margin:2px 0;padding:8px"><option value="link">Link da consultare (nessuna importazione)</option><option value="json">JSON importabile (formato galenica-import-v1)</option></select><br>' +
      '<input id="nl-note" placeholder="Note (facoltative)" style="margin:2px 0;width:100%"><button data-az="aggiungi">Aggiungi</button></div>';
    const lista = voci.filter((v) => (!fonteSel || v.fonte === fonteSel) && (!q || JSON.stringify([v.nome, v.nome_scientifico, v.composti, v.evidenze.map((e) => e.area)]).toLowerCase().includes(q)));
    h += '<h3>Banca dati ' + (fonteSel ? '(' + esc(fonteSel) + ')' : '') + ': ' + lista.length + ' voci</h3>';
    h += lista.slice(0, 80).map((v) => {
      const r = Coll.riepilogoVoce(v), best = (v.evidenze || []).map((e) => e.livello).sort()[0];
      return '<div class="card"><b>' + esc(v.nome) + '</b> <i>' + esc(v.nome_scientifico) + '</i> ' + (best ? pillL(best) : '') + ' ' + dataN(r.fonti_da_verificare) + (v.solo_sicurezza ? ' <span class="pill" style="background:#f87171">solo sicurezza</span>' : '') +
        '<div class="fonti">' + esc(r.aree.join(' · ')) + '</div>' +
        '<button data-az="det" data-id="' + esc(v.id) + '">' + (aperta === v.id ? 'Chiudi' : 'Dettaglio') + '</button> ' +
        (Coll.soloSicurezza(v) ? '' : '<button data-az="lab" data-id="' + esc(v.id) + '">＋ Laboratorio</button>') + (aperta === v.id ? dettaglio(v) : '') + '</div>';
    }).join('') + (lista.length > 80 ? '<div class="card">Mostrate le prime 80: restringi la ricerca.</div>' : '');
    app.innerHTML = h;
    if (nl) { /* mantiene i campi dopo il ridisegno */ }
  }

  // ---------- Laboratorio ----------
  const progetti = () => lista_(lg(K_PROG, [])).map(progettoPulito);
  function ingrDaComposto(p, i) {
    const c = p.composti[i], chiavi = {};
    (c.fonti || []).forEach((f, k) => { chiavi['r' + k] = { citazione: f.titolo, anno: f.anno, tipo: f.tipo, pmid: f.tipo === 'PMID' ? f.rif : '', doi: '', url: f.url || '', verifica: f.tipo === 'PMID' ? 'pubmed' : 'da-verificare', nota: '' }; });
    const ks = Object.keys(chiavi);
    return { id: 'patologia:' + p.id + ':' + i, fonte: 'galenica', nome: c.nome, nome_scientifico: '', categoria: c.classe, sintesi: c.sintesi, parti_usate: [], forme: [], composti: [],
      meccanismi: [{ testo: c.meccanismo, fonti: ks }], evidenze: [{ area: p.nome, livello: c.livello, livello_originale: c.livello, sintesi: c.sintesi, fonti: ks }], tradizioni: [],
      sicurezza: { sintesi: c.sicurezza || '', controindicazioni: [], interazioni: [{ tipo: 'teorica', testo: c.interazioni || '', fonti: [] }], effetti_avversi: [], note: '' },
      lacune: [], limiti: [], fonti_citate: chiavi, origine_url: '', solo_sicurezza: false, verificato_da_galenica: false,
      dosi_documentate: (c.dosi_documentate || []).map((d) => ({ testo: d.testo, popolazione: d.popolazione, indicazione: d.indicazione || '', fonti: (d.fonti || []).map((pm) => !pm ? undefined : ks.find((k) => chiavi[k].pmid === pm || chiavi[k].doi === pm)) })).filter((d) => d.fonti.length && d.fonti.every(Boolean)),
      gruppo_alternative: c.gruppo_alternative || '', escludi_proposte: c.escludi_proposte || '' };
  }
  function assicuraProgetto() {
    let P = progetti();
    if (!P.length) { P = [{ id: rid(), nome: 'Nuovo progetto', tipo: 'farmaco', obiettivo: '', ingredienti: [], controlli: {}, note: '', creato: new Date().toISOString().slice(0, 10) }]; sv(K_PROG, P); }
    if (!P.some((p) => p.id === progSel)) progSel = P[0].id;
    return P;
  }
  function aggiungiIngr(ing) {
    if (!ing || Coll.soloSicurezza(ing)) { msg = 'Voce non aggiungibile: scheda di sola sicurezza.'; return false; }
    const P = assicuraProgetto(), p = P.find((x) => x.id === progSel);
    if (p.ingredienti.some((x) => x.id === ing.id)) { msg = ing.nome + ' è già nel progetto.'; return false; }
    p.ingredienti.push(ing); sv(K_PROG, P); msg = ing.nome + ' aggiunto a "' + p.nome + '".'; return true;
  }
  let proposte = null;
  const Lab = {
    daComposto(pid, i) { const p = tutte.find((x) => x.id === pid); if (!p) return; aggiungiIngr(ingrDaComposto(p, i)); mostra('lab'); }
  };
  window.Lab = Lab;

  function vistaLab() {
    const P = assicuraProgetto(), p = P.find((x) => x.id === progSel);
    let h = '<h2>Laboratorio</h2><div class="avviso" style="margin-bottom:8px">Spazio di ricerca per ideare farmaci o integratori partendo dalle banche dati collegate. Le dosi, quando presenti, sono solo quelle riportate dalle fonti citate: è un dossier di studio, non una ricetta.</div>';
    if (msg) h += '<div class="card pre">' + esc(msg) + '</div>';
    h += '<div class="card"><select id="lab-sel" style="padding:8px">' + P.map((x) => '<option value="' + esc(x.id) + '"' + (x.id === progSel ? ' selected' : '') + '>' + esc(x.nome) + '</option>').join('') + '</select> <button data-az="pnuovo">Nuovo progetto</button> <button data-az="pdel">Elimina progetto</button></div>';
    h += '<div class="card"><b>Nome</b> <input id="p-nome" value="' + esc(p.nome) + '" style="width:60%"> <select id="p-tipo" style="padding:8px"><option value="farmaco"' + (p.tipo === 'farmaco' ? ' selected' : '') + '>Ricerca per nuovo farmaco</option><option value="integratore"' + (p.tipo === 'integratore' ? ' selected' : '') + '>Studio per integratore</option></select><br>' +
      '<b>Obiettivo</b> <select id="p-ob" style="padding:8px;margin-top:4px"><option value="">(nessuno)</option>' + tutte.map((x) => '<option' + (x.nome === p.obiettivo ? ' selected' : '') + '>' + esc(x.nome) + '</option>').join('') + '</select> <button data-az="psalva">Salva</button></div>';
    h += '<h3>Proposte automatiche</h3><div class="card"><div>Il Laboratorio confronta le schede della piattaforma e le fonti collegate e propone composizioni per l\'obiettivo scelto. Livelli, fonti e sicurezza sono mostrati per ogni componente.</div><button data-az="genera">Genera proposte per l\'obiettivo</button></div>';
    if (proposte && proposte.prog === progSel) {
      h += proposte.r.proposte.length ? proposte.r.proposte.map((pr, i) => '<div class="card"><b>' + esc(pr.titolo) + '</b>' + pr.avvisi.map((a) => '<div class="pre">' + esc(a) + '</div>').join('') +
        pr.componenti.map((c) => '<div class="card"><b>' + esc(c.nome) + '</b> ' + pillL(c.livello) + ' <i>' + esc(c.ruolo) + '</i><div class="fonti">' + esc(c.origine) + '</div>' + (c.alternative && c.alternative.length ? '<div class="pre">Alternative equivalenti secondo le fonti (non associare): ' + esc(c.alternative.join(', ')) + '</div>' : '') + '<ul>' + c.motivi.map((m) => '<li>' + esc(m) + '</li>').join('') + '</ul>' +
          (c.dosi.length ? c.dosi.map((d) => '<div class="fonti">' + esc(d) + '</div>').join('') : '<div class="fonti">Dose non documentata nelle fonti: nessuna dose indicata.</div>') +
          (c.avviso_tossicita ? '<div class="pre" style="border-color:#f87171;color:#fecaca">⚠ La sicurezza dichiara tossicità o finestra terapeutica stretta: candidato solo per studi di laboratorio.</div>' : '') + '<div class="pre">Sicurezza: ' + esc(c.sicurezza) + '</div></div>').join('') +
        (pr.interazioni_segnalate.length ? '<div class="pre">Interazioni segnalate: ' + esc(pr.interazioni_segnalate.join(' · ')) + '</div>' : '') +
        '<button data-az="usaProp" data-i="' + i + '">Aggiungi i componenti al progetto</button></div>').join('') : '<div class="card">Nessuna proposta: nessuna voce pertinente con fonti per questo obiettivo.</div>';
      if (proposte.r.esclusi.length) h += '<div class="fonti">Esclusi: ' + esc(proposte.r.esclusi.map((x) => x.nome + ' (' + x.motivo + ')').join('; ')) + '</div>';
    }
    h += '<h3>Ingredienti (' + p.ingredienti.length + ')</h3>' + (p.ingredienti.map((v) => {
      const r = Coll.riepilogoVoce(v), best = (v.evidenze || []).map((e) => e.livello).sort()[0];
      return '<div class="card"><b>' + esc(v.nome) + '</b> <i>' + esc(v.nome_scientifico || v.categoria) + '</i> ' + (best ? pillL(best) : '') + ' ' + dataN(r.fonti_da_verificare) + '<div class="pre">' + esc((v.sicurezza && v.sicurezza.sintesi) || 'Sicurezza non indicata: principio di precauzione.') + '</div><div class="fonti">Origine: ' + origineVoce(v) + ' · Aree: ' + esc(r.aree.join(', ')) + '</div><button data-az="ring" data-id="' + esc(v.id) + '">Rimuovi</button></div>';
    }).join('') || '<div class="card">Nessun ingrediente. Aggiungili da "Fonti collegate" o dai composti di una patologia.</div>');
    if (p.ingredienti.length) {
      const aree = Object.create(null);
      p.ingredienti.forEach((v) => (v.evidenze || []).forEach((e) => { (aree[e.area] = aree[e.area] || []).push(v.nome + ' (' + e.livello + ')'); }));
      h += '<h3>Aree coperte</h3><div class="card">' + Object.keys(aree).map((a) => '<div><b>' + esc(a) + '</b>: ' + esc(aree[a].join(', ')) + (aree[a].length > 1 ? ' <i>– più ingredienti sulla stessa area: valutare sovrapposizioni e interazioni</i>' : '') + '</div>').join('') + '</div>';
    }
    h += '<h3>Controlli obbligatori</h3><div class="card">' + Coll.CONTROLLI.map((c) => '<label style="display:block"><input type="checkbox" data-az="ctrl" data-id="' + c.id + '"' + (p.controlli[c.id] ? ' checked' : '') + '> ' + esc(c.testo) + '</label>').join('') + '</div>';
    h += '<div class="card"><b>Note</b><br><textarea id="p-note" style="width:100%;min-height:70px">' + esc(p.note) + '</textarea><br><button data-az="psalva">Salva</button> <button data-az="esporta">Scarica dossier (Markdown)</button> <button data-az="stampa">Stampa</button></div>';
    app.innerHTML = h;
  }

  function mostra(v) {
    vista = v; document.body.dataset.vista = v; msg = v === 'fonti' || v === 'lab' ? msg : ''; nav();
    if (v === 'patologie') lista(); else if (v === 'fonti') vistaFonti(); else if (v === 'bersagli' && window.vistaBersagli) window.vistaBersagli(); else vistaLab();
  }
  window.mostra = mostra;
  window.VociCollegate = () => voci;
  window.Ricerca = () => (vista === 'fonti' ? vistaFonti() : vista === 'lab' || vista === 'bersagli' ? null : lista());

  const az = {
    genera() {
      const P = progetti(), p = P.find((x) => x.id === progSel); if (!p) return vistaLab();
      const ob = $('#p-ob'); if (ob) { p.obiettivo = ob.value; sv(K_PROG, P); }
      const pat = tutte.find((x) => x.nome === p.obiettivo);
      if (!pat) { msg = 'Scegli prima un obiettivo (patologia) e premi Salva.'; proposte = null; return vistaLab(); }
      const cand = (pat.composti || []).map((_, i) => ingrDaComposto(pat, i)).concat(voci);
      proposte = { prog: progSel, r: Coll.proponiComposizioni(pat, cand) }; msg = ''; vistaLab();
    },
    usaProp(d) {
      if (!proposte || proposte.prog !== progSel) return; const pr = proposte.r.proposte[Number(d.i)]; if (!pr) return;
      let n = 0; pr.componenti.forEach((c) => { if (aggiungiIngr(c.voce)) n++; }); msg = n + ' componenti aggiunti al progetto.'; vistaLab();
    },

    esplora(d) { fonteSel = fonteSel === d.id ? '' : d.id; vistaFonti(); },
    det(d) { aperta = aperta === d.id ? '' : d.id; vistaFonti(); },
    lab(d) { const v = voci.find((x) => x.id === d.id); if (aggiungiIngr(v)) { mostra('lab'); } else vistaFonti(); },
    rimuovi(d) { sv(K_LINK, lg(K_LINK, []).filter((x) => x.id !== d.id)); localStorage.removeItem(K_IMP + d.id); carica().then(vistaFonti); },
    async aggiungi() {
      const nome = $('#nl-nome').value.trim(), url = Coll.urlSicuro($('#nl-url').value.trim()), tipo = $('#nl-tipo').value, note = $('#nl-note').value.trim();
      if (!nome || !url) { msg = 'Servono un nome e un indirizzo https valido.'; return vistaFonti(); }
      const l = { id: 'c-' + rid(), nome: nome, url: url, tipo: tipo, descrizione: note || (tipo === 'link' ? 'Link da consultare (non importato).' : 'JSON importabile.'), avvisi: ['Collegamento aggiunto dall\'utente: non verificato dalla piattaforma.'], data: new Date().toISOString().slice(0, 10) };
      const L = lg(K_LINK, []); L.push(l); sv(K_LINK, L);
      msg = 'Collegamento aggiunto.';
      if (tipo === 'json') await importa(l);
      await carica(); vistaFonti();
    },
    async reimporta(d) { const l = lg(K_LINK, []).find((x) => x.id === d.id); if (l) await importa(l); await carica(); vistaFonti(); },
    async aggiorna(d) {
      const c = registro.find((x) => x.id === d.id);
      try {
        msg = 'Aggiornamento in corso…'; vistaFonti();
        const nuove = await Coll.caricaManualeDaRete(c);
        voci = voci.filter((v) => v.fonte !== c.id).concat(nuove);
        c._info = { data_sincronizzazione: new Date().toISOString().slice(0, 10), commit: 'rete (non salvato offline)' };
        msg = 'Aggiornate ' + nuove.length + ' voci dalla rete (solo per questa sessione).';
      } catch (e) { msg = 'Aggiornamento non riuscito (' + e.message + '). Resta l\'istantanea offline.'; }
      vistaFonti();
    },
    pnuovo() { const P = progetti(); const p = { id: rid(), nome: 'Progetto ' + (P.length + 1), tipo: 'farmaco', obiettivo: '', ingredienti: [], controlli: {}, note: '', creato: new Date().toISOString().slice(0, 10) }; P.push(p); sv(K_PROG, P); progSel = p.id; vistaLab(); },
    pdel() { if (!confirm('Eliminare il progetto?')) return; sv(K_PROG, progetti().filter((x) => x.id !== progSel)); progSel = ''; vistaLab(); },
    psalva() { const P = progetti(), p = P.find((x) => x.id === progSel); if (!p) return vistaLab(); p.nome = $('#p-nome').value.trim() || p.nome; p.tipo = $('#p-tipo').value; p.obiettivo = $('#p-ob').value; p.note = $('#p-note').value; sv(K_PROG, P); msg = 'Progetto salvato.'; vistaLab(); },
    ring(d) { const P = progetti(), p = P.find((x) => x.id === progSel); if (!p) return vistaLab(); p.ingredienti = p.ingredienti.filter((x) => x.id !== d.id); sv(K_PROG, P); vistaLab(); },
    ctrl(d, el) { const P = progetti(), p = P.find((x) => x.id === progSel); if (!p) return; p.controlli[d.id] = el.checked; sv(K_PROG, P); },
    esporta() { az.psalva(); const p = progetti().find((x) => x.id === progSel); if (!p) return; const nomi = {}; registro.forEach((c) => { nomi[c.id] = c.nome; }); nomi.galenica = 'Piattaforma Galenica'; const md = Coll.costruisciDossier(p, p.ingredienti, p.obiettivo, { nomiFonti: nomi }); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([md], { type: 'text/markdown' })); a.download = 'dossier-' + p.nome.replace(/[^a-z0-9]+/gi, '-').toLowerCase() + '.md'; document.body.appendChild(a); a.click(); a.remove(); },
    stampa() { print(); }
  };

  async function importa(l) {
    try {
      const j = await (await fetch(l.url)).json();
      const r = Coll.validaImport(j);
      if (!r.ok) { msg = 'Importazione rifiutata: ' + r.errori.slice(0, 3).join('; '); return; }
      r.voci.forEach((v) => { v.fonte = l.id; v.id = l.id + ':' + v.id.split(':').pop(); });
      sv(K_IMP + l.id, r.voci);
      msg = 'Importate ' + r.voci.length + ' voci' + (r.errori.length ? ' (scartate: ' + r.errori.length + ')' : '') + '. Restano non verificate.';
    } catch (e) { msg = 'Importazione non riuscita: ' + e.message + ' (il sito deve consentire l\'accesso da altri domini).'; }
  }

  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-az]');
    if (!b || b.tagName === 'INPUT') return;
    const f = az[b.dataset.az]; if (f) f(b.dataset, b);
  });
  document.addEventListener('change', (e) => {
    if (e.target.id === 'lab-sel') { progSel = e.target.value; vistaLab(); }
    else if (e.target.dataset && e.target.dataset.az === 'ctrl') az.ctrl(e.target.dataset, e.target);
  });
  document.querySelectorAll('#vie button').forEach((b) => { b.onclick = () => mostra(b.dataset.vista); });
  carica().then(() => { nav(); }).catch(() => { msg = 'Alcuni collegamenti non si sono caricati.'; });
})();
