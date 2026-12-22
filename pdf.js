/* Generatore minimo di PDF (testo, A4, Helvetica) senza librerie: funziona anche offline e testabile in Node.
   Uso: Pdf.crea(blocchi, { titolo, piede }) → Uint8Array.
   Blocchi: { t: 'h1' | 'h2' | 'h3' | 'p' | 'li' | 'avviso', testo } oppure { t: 'sp' }. */
(function (root) {
  'use strict';
  // Larghezze Helvetica (per 1000) dei caratteri ASCII 32–126, per andare a capo senza tagliare le righe.
  const W = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015,
    667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333,
    556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
  const CP1252 = { 0x20ac: 0x80, 0x201a: 0x82, 0x201e: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x2030: 0x89, 0x2039: 0x8b, 0x2018: 0x91, 0x2019: 0x92, 0x201c: 0x93, 0x201d: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x2122: 0x99, 0x203a: 0x9b, 0x152: 0x8c, 0x153: 0x9c, 0x160: 0x8a, 0x161: 0x9a, 0x17d: 0x8e, 0x17e: 0x9e, 0x178: 0x9f };
  const SOST = { '⚠': '(!)', '→': '->', '←': '<-', '↔': '<->', '≥': '>=', '≤': '<=', '≈': '~', 'α': 'alfa', 'β': 'beta', 'γ': 'gamma', 'δ': 'delta', 'κ': 'kappa', 'λ': 'lambda', '−': '-', '‑': '-', '\u00a0': ' ', '\u2009': ' ', '\u200a': ' ', '\u202f': ' ', '✓': 'si', '✔': 'si' };
  const MAX_BLOCCHI = 20000;

  /** Testo Unicode → codici WinAnsi (cp1252); i caratteri non rappresentabili diventano «?». */
  function codifica(s) {
    s = String(s == null ? '' : s).normalize('NFC').replace(/[\u0000-\u001f\u007f]+/g, ' ');
    const out = [];
    for (const ch of s) {
      const r = SOST[ch] != null ? SOST[ch] : ch;
      for (const c of r) { const n = c.codePointAt(0); out.push(n >= 32 && n < 127 ? n : (n >= 0xa0 && n <= 0xff) ? n : CP1252[n] || 63); }
    }
    return out;
  }
  const larg = (c) => (c >= 32 && c < 127 ? W[c - 32] : 556);
  /** Lunghezza in punti di una riga già codificata. */
  const lung = (cod, pt, neretto) => cod.reduce((s, c) => s + larg(c), 0) * pt / 1000 * (neretto ? 1.07 : 1);

  /** Va a capo per larghezza; le parole più lunghe della riga (indirizzi) vengono spezzate. */
  function aCapo(testo, pt, neretto, maxW) {
    const righe = []; let cur = [];
    const parole = codifica(testo).reduce((a, c) => { if (c === 32) a.push([]); else { if (!a.length) a.push([]); a[a.length - 1].push(c); } return a; }, []);
    parole.forEach((p) => {
      while (lung(p, pt, neretto) > maxW) { // parola troppo lunga: spezzala
        let n = 1; while (n < p.length && lung(p.slice(0, n + 1), pt, neretto) <= maxW) n++;
        if (cur.length) { righe.push(cur); cur = []; }
        righe.push(p.slice(0, n)); p = p.slice(n);
      }
      const prova = cur.length ? cur.concat([32], p) : p;
      if (cur.length && lung(prova, pt, neretto) > maxW) { righe.push(cur); cur = p; } else cur = prova;
    });
    if (cur.length || !righe.length) righe.push(cur);
    return righe;
  }

  const lit = (cod) => cod.map((c) => (c === 40 || c === 41 || c === 92 ? '\\' + String.fromCharCode(c) : c < 127 ? String.fromCharCode(c) : '\\' + c.toString(8).padStart(3, '0'))).join('');
  const STILI = { h1: [17, true, 6, 6], h2: [13, true, 10, 4], h3: [11, true, 8, 3], p: [10, false, 0, 4], li: [10, false, 0, 2], avviso: [10, true, 0, 5] };

  function crea(blocchi, opz) {
    opz = opz || {};
    const PW = 595, PH = 842, M = 50, FOOT = 40, maxW = PW - 2 * M;
    const pagine = [[]]; let y = PH - M;
    const nuova = () => { pagine.push([]); y = PH - M; };
    (Array.isArray(blocchi) ? blocchi.slice(0, MAX_BLOCCHI) : []).forEach((b) => {
      if (!b || typeof b !== 'object') return;
      if (b.t === 'sp') { y -= 8; return; }
      const st = STILI[b.t] || STILI.p, pt = st[0], neretto = st[1], ind = b.t === 'li' ? 14 : 0, lh = pt * 1.3;
      const righe = aCapo(b.testo, pt, neretto, maxW - ind);
      y -= st[2];
      // un titolo non resta solo in fondo alla pagina
      const serve = (b.t === 'h1' || b.t === 'h2' || b.t === 'h3' ? lh * (righe.length + 2) : lh);
      if (y - serve < FOOT + M / 2) nuova();
      righe.forEach((r, i) => {
        if (y - lh < FOOT + M / 2) nuova();
        y -= lh;
        pagine[pagine.length - 1].push({ x: M + ind, y: y, pt: pt, n: neretto, c: r, pun: b.t === 'li' && i === 0 });
      });
      y -= st[3];
    });
    // oggetti
    const out = []; const off = []; let len = 0;
    const push = (s) => { out.push(s); len += s.length; };
    const obj = (n, corpo) => { off[n] = len; push(n + ' 0 obj\n' + corpo + '\nendobj\n'); };
    const nP = pagine.length;
    push('%PDF-1.4\n');
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, '<< /Type /Pages /Kids [' + pagine.map((_, i) => (6 + i * 2) + ' 0 R').join(' ') + '] /Count ' + nP + ' >>');
    obj(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    obj(4, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    const piede = opz.piede || '';
    pagine.forEach((righe, i) => {
      let c = 'BT\n';
      righe.forEach((r) => {
        c += '/F' + (r.n ? 2 : 1) + ' ' + r.pt + ' Tf 1 0 0 1 ' + r.x + ' ' + r.y.toFixed(2) + ' Tm (' + (r.pun ? '- ' : '') + lit(r.c) + ') Tj\n';
      });
      c += '/F1 8 Tf 1 0 0 1 ' + M + ' 30 Tm (' + lit(codifica((piede ? piede + '  -  ' : '') + 'pagina ' + (i + 1) + ' di ' + nP)) + ') Tj\nET\n';
      obj(5 + i * 2, '<< /Length ' + c.length + ' >>\nstream\n' + c + 'endstream');
      obj(6 + i * 2, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + PW + ' ' + PH + '] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ' + (5 + i * 2) + ' 0 R >>');
    });
    const tot = 5 + nP * 2, xref = len;
    let x = 'xref\n0 ' + tot + '\n0000000000 65535 f \n';
    for (let n = 1; n < tot; n++) x += String(off[n]).padStart(10, '0') + ' 00000 n \n';
    const tit = opz.titolo ? '/Title (' + lit(codifica(opz.titolo)) + ') ' : '';
    push(x + 'trailer\n<< /Size ' + tot + ' /Root 1 0 R /Info << ' + tit + '/Producer (Piattaforma Galenica) >> >>\nstartxref\n' + xref + '\n%%EOF\n');
    const s = out.join(''); const u = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 255;
    return u;
  }

  const Pdf = { crea, codifica, aCapo };
  if (typeof module !== 'undefined' && module.exports) module.exports = Pdf; else root.Pdf = Pdf;
})(typeof window !== 'undefined' ? window : globalThis);
