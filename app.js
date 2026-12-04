const LIV={A:'Evidenza clinica solida (RCT/meta-analisi/linee guida)',B:'Evidenza clinica limitata',C:'PRECLINICO – in vitro/animale: efficacia nell\'uomo non dimostrata',D:'Uso tradizionale – fonte storica, non prova di efficacia',E:'Omeopatia – le revisioni sistematiche non mostrano efficacia oltre il placebo'};
const $=s=>document.querySelector(s),app=$('#app');let tutte=[];
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const pill=l=>`<span class="pill ${esc(l)}" title="${esc(LIV[l]||'')}">Livello ${esc(l)}</span>`;
const fonti=f=>!f||!f.length?'<div class="fonti">⚠ Nessuna fonte</div>':`<div class="fonti">Fonti: ${f.map(x=>{const u=x.url||(x.tipo==='PMID'?'https://pubmed.ncbi.nlm.nih.gov/'+x.rif:x.tipo==='DOI'?'https://doi.org/'+x.rif:'');const t=`${esc(x.tipo)} ${esc(x.rif)} – ${esc(x.titolo)} (${esc(x.anno)})`;return u?`<a href="${esc(u)}" target="_blank" rel="noopener">${t}</a>`:t}).join(' · ')}</div>`;
async function init(){$('#leg').innerHTML=Object.keys(LIV).map(l=>pill(l)+' '+esc(LIV[l].split(' – ')[0].split(' (')[0])).join(' &nbsp; ');
 try{const i=await (await fetch('data/index.json')).json();tutte=await Promise.all(i.patologie.map(id=>fetch(`data/patologie/${id}.json`).then(r=>r.json())))}catch(e){}
 lista();$('#q').oninput=lista;if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js')}
function lista(){const q=$('#q').value.toLowerCase();const r=tutte.filter(p=>JSON.stringify(p).toLowerCase().includes(q));
 app.innerHTML=r.length?r.map(p=>`<div class="card"><h2>${esc(p.nome)}</h2><div>${esc(p.sintesi)}</div><div class="fonti">Ricerca del ${esc(p.data_ricerca)}</div><button onclick="scheda('${esc(p.id)}')">Apri</button></div>`).join(''):'<div class="card">Nessuna patologia ancora. Inseriscila in sessione e la ricerca comparirà qui.</div>'}
function scheda(id){const p=tutte.find(x=>x.id===id);const s=(t,a,f)=>a&&a.length?`<h3>${t}</h3>`+a.map(f).join(''):'';
 app.innerHTML=`<button onclick="lista()">← Indietro</button><button onclick="print()">Stampa</button><h2>${esc(p.nome)}</h2><p>${esc(p.sintesi)}</p>`+
 s('Meccanismi coinvolti',p.meccanismi,m=>`<div class="card"><b>${esc(m.nome)}</b><div>${esc(m.descrizione)}</div>${fonti(m.fonti)}</div>`)+
 s('Composti',p.composti,c=>`<div class="card">${pill(c.livello)} <b>${esc(c.nome)}</b> <i>${esc(c.classe)}</i>${c.livello==='C'?'<div class="pre">⚠ Dati preclinici: non trasferibili all\'uomo senza studi clinici.</div>':''}${c.livello==='E'?'<div class="pre">'+esc(LIV.E)+'</div>':''}<div>${esc(c.meccanismo)}</div><div>${esc(c.sintesi)}</div><div><b>Sicurezza:</b> ${esc(c.sicurezza)}</div><div><b>Interazioni:</b> ${esc(c.interazioni)}</div>${fonti(c.fonti)}</div>`)+
 s('Associazioni suggerite (ipotesi)',p.associazioni,a=>`<div class="card">${pill(a.livello)} <b>${a.composti.map(esc).join(' + ')}</b><div>${esc(a.razionale)}</div><div class="pre">${esc(a.avvertenze)}</div>${fonti(a.fonti)}</div>`)+
 s('Medicine tradizionali, fitoterapia, omeopatia, trattati',p.tradizione,t=>`<div class="card"><b>${esc(t.rimedio)}</b> <i>${esc(t.tradizione)}</i><div>${esc(t.uso)}</div>${fonti(t.fonti)}</div>`)+
 s('Trial clinici registrati (clinicaltrials.gov)',p.trial,t=>`<div class="card"><b>${esc(t.titolo)}</b> <i>${esc(t.fase)} – ${esc(t.stato)}</i><div>${esc(t.intervento)}</div><div class="fonti"><a href="${esc(t.url)}" target="_blank" rel="noopener">${esc(t.nct)}</a></div></div>`)+
 (p.lacune?`<div class="card"><b>Lacune e limiti:</b> ${esc(p.lacune)}</div>`:'')+(p.avvisi?`<div class="card pre">${esc(p.avvisi)}</div>`:'')}
init();
