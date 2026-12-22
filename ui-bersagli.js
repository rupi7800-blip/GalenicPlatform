/* Vista «Bersagli»: ricerca per meccanismo molecolare o bersaglio.
   Dipende da app.js (esc, pill, tutte, app, scheda), collegamenti.js (Coll) e bersagli.js (Bers). */
(function () {
  'use strict';
  const K = 'galenica.bersagli.import', KC = 'galenica.bersagli.cercati', MAXC = 30;
  let bdAvviso = '', curati = [], importati = [], q = '', ctx = '', msg = '', impTxt = '';

  const leggi = () => {
    let raw = null;
    try { raw = localStorage.getItem(K); } catch (e) { return []; }
    if (raw === null) return [];
    try { const v = JSON.parse(raw); return Array.isArray(v) ? v.filter((b) => b && typeof b === 'object' && Array.isArray(b.molecole)).map(Bers.ripulisci).filter(Boolean) : []; }
    catch (e) { try { localStorage.setItem(K + '.corrotto', raw); } catch (x) { /* spazio esaurito */ } return []; }
  };
  /** Elenco delle ricerche fatte (le più recenti per prime), conservato nel dispositivo. */
  const leggiC = () => { try { const v = JSON.parse(localStorage.getItem(KC) || '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string' && x.trim()).slice(0, MAXC) : []; } catch (e) { return []; } };
  let cercati = leggiC();
  const ricorda = (t) => {
    t = String(t || '').trim().slice(0, 200); if (!t) return;
    cercati = [t].concat(cercati.filter((x) => x.toLowerCase() !== t.toLowerCase())).slice(0, MAXC);
    try { localStorage.setItem(KC, JSON.stringify(cercati)); } catch (e) { /* spazio esaurito: l'elenco vale solo per questa visita */ }
  };
  const oggi = () => new Date().toISOString().slice(0, 10);
  const cercaDi = (t) => Bers.cerca(t, curati.concat(importati), tutte, typeof window.VociCollegate === 'function' ? window.VociCollegate() : []);
  /** Crea il PDF nel dispositivo (nessun dato esce dalla pagina) e lo fa scaricare. */
  function scaricaPdf(elenco, nome) {
    try {
      const bytes = Pdf.crea(Bers.documentoRicerche(elenco, { avviso: bdAvviso, data: oggi() }), { titolo: 'Piattaforma Galenica - ricerche per bersaglio', piede: 'Piattaforma Galenica' });
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
      const a = document.createElement('a'); a.href = url; a.download = nome; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      msg = 'PDF creato: ' + nome;
    } catch (e) { msg = 'Non è stato possibile creare il PDF in questo dispositivo.'; }
    vistaBersagli();
  }
  const salva = () => localStorage.setItem(K, JSON.stringify(importati));
  const arr = (x) => (Array.isArray(x) ? x : []);

  async function carica() {
    importati = leggi();
    try { const r = await (await fetch('data/bersagli.json')).json(); curati = arr(r.bersagli).filter((b) => b && typeof b === 'object'); bdAvviso = typeof r.avviso === 'string' ? r.avviso : ''; } catch (e) { curati = []; }
  }

  function fontiB(f) {
    const a = arr(f).filter((x) => x && typeof x === 'object');
    if (!a.length) return '<div class="fonti">⚠ Nessuna fonte</div>';
    return '<div class="fonti">Fonti: ' + a.map((x) => {
      const u = Coll.urlSicuro(x.url) || (x.tipo === 'PMID' ? 'https://pubmed.ncbi.nlm.nih.gov/' + encodeURIComponent(x.rif) : x.tipo === 'DOI' ? 'https://doi.org/' + encodeURI(x.rif) : '');
      const t = esc(x.tipo) + ' ' + esc(x.rif) + ' – ' + esc(x.titolo) + (x.anno ? ' (' + esc(x.anno) + ')' : '');
      return u ? '<a href="' + esc(u) + '" target="_blank" rel="noopener">' + t + '</a>' : t;
    }).join(' · ') + '</div>';
  }

  function molecola(m, b, evid) {
    const sp = m.tipo !== 'farmaco' || !Bers.eApprovato(m.stato);
    let h = '<div class="card"><b>' + esc(m.nome) + '</b> ';
    h += '<span class="chip">' + esc(m.azione) + '</span><span class="chip">' + esc(m.stato) + '</span>' + (m.classe ? '<span class="chip">' + esc(m.classe) + '</span>' : '') + (m.chembl ? '<span class="chip">' + esc(m.chembl) + '</span>' : '');
    if (evid) h += '<div class="fonti">Trovata tramite questa molecola.</div>';
    if (sp) h += '<div class="pre">⚠ ' + (m.tipo === 'naturale' ? 'Prodotto naturale: ' : '') + 'dati sperimentali o preclinici: efficacia e sicurezza nell\'uomo non dimostrate.</div>';
    if (m.note) h += '<div>' + esc(m.note) + '</div>';
    if (m.avvisi) h += '<div class="pre">' + esc(m.avvisi) + '</div>';
    const sch = Bers.schedePerMolecola(m, tutte);
    if (sch.length) h += '<div>' + sch.map((s) => '<button data-bz="scheda" data-id="' + esc(s.id) + '">Scheda: ' + esc(s.nome) + '</button>').join('') + '</div>';
    return h + fontiB(m.fonti) + '</div>';
  }

  function bersaglio(r) {
    const b = r.bersaglio;
    let h = '<details class="sez" open><summary><span>' + esc(b.nome) + '<span class="n">' + arr(b.molecole).length + ' molecole</span></span></summary><div class="corpo">';
    if (b.importato) h += '<div class="pre">Risultato caricato dalla sessione: non verificato dalla piattaforma. Controlla le fonti.</div>';
    h += '<div>' + [b.gene && 'Gene ' + b.gene, b.uniprot && 'UniProt ' + b.uniprot, b.chembl && 'ChEMBL ' + b.chembl].filter(Boolean).map((x) => '<span class="chip">' + esc(x) + '</span>').join('') + '</div>';
    if (b.tipo) h += '<div><b>Tipo:</b> ' + esc(b.tipo) + '</div>';
    if (b.via) h += '<div><b>Via o processo:</b> ' + esc(b.via) + '</div>';
    if (b.ruolo) h += '<div>' + esc(b.ruolo) + '</div>';
    h += fontiB(b.fonti) + '<h3>Molecole e farmaci che agiscono su questo bersaglio</h3>';
    h += arr(b.molecole).filter((m) => m && typeof m === 'object').map((m) => molecola(m, b, r.molecoleTrovate.indexOf(m.nome) >= 0)).join('');
    if (b.lacune) h += '<div class="card"><b>Lacune e limiti:</b> ' + esc(b.lacune) + '</div>';
    return h + '</div></details>';
  }

  function vistaBersagli() {
    const dom = q.trim(), vecchio = document.getElementById('b-imp'), imp = vecchio ? vecchio.value : impTxt;
    impTxt = imp;
    let h = '<h2>Ricerca per meccanismo o bersaglio</h2><div class="card"><div>Scrivi un bersaglio (per esempio «sclerostina», «RANKL», «recettore PTH1R») o un meccanismo («inibitore della farnesil pirofosfato sintasi»): la piattaforma elenca le molecole e i farmaci che agiscono su di esso. Se non lo trova, prepara la ricerca da copiare in sessione.</div>';
    h += '<div class="rb" style="margin-top:8px"><input id="b-q" type="search" aria-label="Bersaglio o meccanismo" placeholder="Bersaglio o meccanismo…" value="' + esc(q) + '"><button data-bz="cerca">Cerca</button></div>';
    if (cercati.length) h += '<div class="rb"><select id="b-rec" aria-label="Bersagli e meccanismi cercati in precedenza"><option value="">Cercati in precedenza (' + cercati.length + ')…</option>' + cercati.map((x, i) => '<option value="' + i + '">' + esc(x) + '</option>').join('') + '</select><button data-bz="svuotaC">Svuota l\'elenco</button></div><div><button data-bz="pdfTutte">Scarica il PDF di tutte le ricerche (' + cercati.length + ')</button></div>';
    h += '<label for="b-ctx">Contesto o patologia (facoltativo, entra nel testo per la sessione)</label><input id="b-ctx" type="text" style="width:100%" value="' + esc(ctx) + '"></div>';
    if (msg) h += '<div class="card pre">' + esc(msg) + '</div>';
    let trovati = 0;
    if (bdAvviso) h += '<div class="card pre">' + esc(bdAvviso) + '</div>';
    if (dom) {
      const voci = typeof window.VociCollegate === 'function' ? window.VociCollegate() : [];
      const ris = Bers.cerca(dom, curati.concat(importati), tutte, voci);
      trovati = ris.bersagli.length;
      h += '<h3>Risultati nel catalogo della piattaforma</h3><div><button data-bz="pdfUna">Scarica il PDF di questa ricerca</button></div>';
      h += trovati ? ris.bersagli.map(bersaglio).join('') : '<div class="card">Nessun bersaglio catalogato corrisponde a «' + esc(dom) + '». Usa «Prepara la ricerca» qui sotto.</div>';
      if (ris.schede.length) h += '<details class="sez"><summary><span>Nelle schede patologia (corrispondenza testuale, non una mappa dei bersagli)<span class="n">' + ris.schede.length + '</span></span></summary><div class="corpo">' + ris.schede.map((s) => '<div class="card">' + (s.livello ? pill(s.livello) + ' ' : '') + '<b>' + esc(s.nome) + '</b> <i>' + esc(s.tipo) + ' · ' + esc(s.patologiaNome) + '</i><div>' + esc(String(s.testo || '').slice(0, 300)) + '</div><button data-bz="scheda" data-id="' + esc(s.patologia) + '">Apri la scheda</button></div>').join('') + '</div></details>';
      if (ris.voci.length) h += '<details class="sez"><summary><span>Nelle fonti collegate<span class="n">' + ris.voci.length + '</span></span></summary><div class="corpo">' + ris.voci.map((v) => '<div class="card"><b>' + esc(v.nome) + '</b> <i>' + esc(v.fonte) + '</i></div>').join('') + '<div class="fonti">Aprile dalla vista «Fonti collegate».</div></div></details>';
      const p = Bers.preparaRicerca(dom, { contesto: ctx });
      h += '<details class="sez chiave"' + (trovati ? '' : ' open') + '><summary><span>Prepara la ricerca per la sessione</span></summary><div class="corpo"><div>La piattaforma non può interrogare direttamente tutte le banche dati. Copia questo testo, incollalo nella sessione con Claude e fai elaborare il risultato: poi caricalo qui sotto con «Carica il risultato».</div>';
      h += '<textarea id="b-prep" class="prep" readonly aria-label="Testo da incollare in sessione">' + esc(p.testo) + '</textarea><div><button data-bz="copia">Copia il testo</button> <span id="b-stato" class="fonti" role="status"></span></div>';
      h += '<h3>Apri la ricerca nelle banche dati</h3><div>' + p.link.map((l) => '<a class="chip" href="' + esc(l.url) + '" target="_blank" rel="noopener">' + esc(l.nome) + '</a>').join('') + '</div><div class="fonti">Link di ricerca: la piattaforma non ne ha verificato il funzionamento e alcune banche dati richiedono accesso o cambiano indirizzo.</div></div></details>';
    }
    h += '<details class="sez"><summary><span>Carica il risultato elaborato in sessione' + (importati.length ? '<span class="n">' + importati.length + ' caricati</span>' : '') + '</span></summary><div class="corpo"><div>Incolla il JSON nel formato «galenica-bersagli-v1». Le molecole senza fonte valida e le sostanze tossiche o psicoattive vengono scartate; le dosi nei testi sono omesse. Il risultato resta nel tuo dispositivo e viene segnalato come non verificato.</div>';
    h += '<textarea id="b-imp" class="prep" aria-label="Risultato da caricare" placeholder=\'{"formato":"galenica-bersagli-v1","bersagli":[…]}\'>' + esc(imp) + '</textarea><div><button data-bz="carica">Carica il risultato</button>' + (importati.length ? ' <button data-bz="svuota">Rimuovi i risultati caricati</button>' : '') + '</div></div></details>';
    app.innerHTML = h;
  }
  window.vistaBersagli = vistaBersagli;

  const az = {
    cerca() { const i = document.getElementById('b-q'), c = document.getElementById('b-ctx'); q = i ? i.value : q; ctx = c ? c.value : ctx; msg = ''; ricorda(q); vistaBersagli(); },
    pdfUna() { const i = document.getElementById('b-q'); q = i ? i.value : q; if (!q.trim()) { msg = 'Scrivi prima una ricerca.'; return vistaBersagli(); } scaricaPdf([{ q: q.trim(), ris: cercaDi(q.trim()) }], 'galenica-ricerca-' + oggi() + '.pdf'); },
    pdfTutte() { if (!cercati.length) { msg = 'Nessuna ricerca da scaricare.'; return vistaBersagli(); } scaricaPdf(cercati.map((t) => ({ q: t, ris: cercaDi(t) })), 'galenica-ricerche-' + oggi() + '.pdf'); },
    svuotaC() { cercati = []; try { localStorage.removeItem(KC); } catch (e) { /* niente da fare */ } vistaBersagli(); },
    scheda(d) { mostra('patologie'); scheda(d.id); },
    copia() {
      const t = document.getElementById('b-prep'), s = document.getElementById('b-stato'); if (!t) return;
      const fine = (ok) => { if (s) s.textContent = ok ? 'Testo copiato: incollalo in sessione.' : 'Copia non riuscita: seleziona il testo e copialo a mano.'; };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t.value).then(() => fine(true), () => { t.select(); fine(false); });
      else { t.select(); try { fine(document.execCommand('copy')); } catch (e) { fine(false); } }
    },
    carica() {
      const t = document.getElementById('b-imp'); if (!t || !t.value.trim()) { msg = 'Incolla prima il risultato.'; return vistaBersagli(); }
      let j; try { j = JSON.parse(t.value); } catch (e) { msg = 'Il testo incollato non è un JSON valido.'; return vistaBersagli(); }
      const r = Bers.validaBersagli(j);
      if (!r.ok) { msg = 'Caricamento rifiutato: ' + r.errori.slice(0, 3).join('; '); return vistaBersagli(); }
      impTxt = ''; r.bersagli.forEach((b) => { importati = importati.filter((x) => x.id !== b.id).concat([b]); });
      try { salva(); msg = 'Caricati ' + r.bersagli.length + ' bersagli' + (r.errori.length ? ' (scartati: ' + r.errori.length + ' — ' + r.errori.slice(0, 2).join('; ') + ')' : '') + '. Restano non verificati.'; } catch (e) { msg = 'Spazio esaurito: risultato non salvato.'; }
      vistaBersagli();
    },
    svuota() { if (!confirm('Rimuovere i risultati caricati?')) return; importati = []; salva(); msg = 'Risultati caricati rimossi.'; vistaBersagli(); }
  };
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-bz]'); if (!b) return; const f = az[b.dataset.bz]; if (f) f(b.dataset); });
  document.addEventListener('change', (e) => {
    if (!e.target || e.target.id !== 'b-rec' || e.target.value === '') return;
    const t = cercati[Number(e.target.value)]; if (typeof t !== 'string') return;
    const c = document.getElementById('b-ctx'); ctx = c ? c.value : ctx; q = t; msg = ''; ricorda(t); vistaBersagli();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target && (e.target.id === 'b-q' || e.target.id === 'b-ctx')) az.cerca(); });
  // La scheda Bersagli non dipende da ui-collegamenti.js: anche se il browser conserva una copia vecchia di quel file, il pulsante apre la vista giusta.
  const vie = document.getElementById('vie');
  if (vie) vie.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-vista=bersagli]'); if (!b) return;
    e.stopPropagation(); document.body.dataset.vista = 'bersagli';
    document.querySelectorAll('#vie button').forEach((x) => x.classList.toggle('on', x === b));
    vistaBersagli();
  }, true);
  carica();
})();
