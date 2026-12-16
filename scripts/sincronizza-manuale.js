#!/usr/bin/env node
/* Crea l'istantanea offline del Manuale di Micologia in data/collegati/manuale-micologia.json.
   Uso: node scripts/sincronizza-manuale.js <percorso-del-clone-del-manuale>
   Il clone si ottiene con: git clone --depth 1 https://github.com/rupi7800-blip/Manuale-di-Micologia <cartella> */
'use strict';
const fs = require('fs');
const path = require('path');
const cp = require('child_process');
const Coll = require('../collegamenti.js');

const clone = process.argv[2];
if (!clone) { console.error('Indica il percorso del clone del Manuale di Micologia.'); process.exit(1); }
const dati = path.join(clone, 'src', 'data');
const fonti = JSON.parse(fs.readFileSync(path.join(dati, 'fonti.json'), 'utf8'));
const cartella = path.join(dati, 'species');
const registro = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'fonti-collegate.json'), 'utf8'));
const cfg = registro.collegamenti.find((c) => c.id === 'manuale-micologia');

const voci = fs.readdirSync(cartella).filter((f) => f.endsWith('.json')).sort().map((f) => {
  const s = JSON.parse(fs.readFileSync(path.join(cartella, f), 'utf8'));
  return Coll.normalizzaManuale(s, fonti, { idFonte: cfg.id, baseUrl: cfg.base_url_scheda });
});
let commit = '';
try { commit = cp.execFileSync('git', ['-C', clone, 'rev-parse', 'HEAD']).toString().trim(); } catch (e) { commit = 'sconosciuto'; }

const out = {
  fonte: { id: cfg.id, nome: cfg.nome, url: cfg.url_repo, adattatore: 'manuale', commit: commit, data_sincronizzazione: new Date().toISOString().slice(0, 10), n_voci: voci.length },
  voci: voci
};
fs.writeFileSync(path.join(__dirname, '..', 'data', 'collegati', 'manuale-micologia.json'), JSON.stringify(out));
console.log('Voci sincronizzate: ' + voci.length + ' (commit ' + commit.slice(0, 7) + ')');
