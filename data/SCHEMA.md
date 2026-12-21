# Scheda patologia: data/patologie/<id>.json
{
 "id":"", "nome":"", "data_ricerca":"AAAA-MM-GG", "sintesi":"",
 "meccanismi":[{"nome":"","descrizione":"","fonti":[F]}],
 "composti":[{"nome":"","classe":"","livello":"A|B|C|D|E","meccanismo":"","sintesi":"",
              "sicurezza":"","interazioni":"","fonti":[F]}],
 "associazioni":[{"composti":["",""],"razionale":"","livello":"","avvertenze":"","fonti":[F]}],
 "tradizione":[{"tradizione":"fitoterapia|ayurveda|MTC|omeopatia|trattato storico","rimedio":"","uso":"","fonti":[F]}],
 "lacune":"", "avvisi":""
}
F = {"tipo":"PMID|DOI|Trattato|Altro","rif":"","titolo":"","anno":"","url":""}

 "trial":[{"nct","titolo","stato","fase","intervento","url"}],
 "conclusione":{"stato","nome","idea","formula_concettuale","avviso_formula","componenti":[{"ruolo","scelta","razionale","fonti"}],
   "prodotti_naturali":[{"nome","ruolo","perche","fonti"}],"piano_test":[{"fase","attivita","criterio"}],"criteri_stop","rischi":[""],"prossimi_passi"}
 (conclusione OBBLIGATORIA in ogni scheda; prodotti_naturali OBBLIGATORI)

## Campi opzionali per le proposte del Laboratorio

- `termini_ricerca` (patologia): prefissi in minuscolo per trovare voci pertinenti nelle fonti collegate.
- `dosi_documentate` (composto): `[{ "testo": "…", "popolazione": "…", "fonti": ["PMID"] }]`. Solo dosi riportate da una fonte citata; mai calcolate.

## Catalogo bersagli: data/bersagli.json

`{ "formato":"galenica-bersagli-v1", "banca_dati":"", "avviso":"", "bersagli":[{ "id","nome","gene","uniprot","chembl","sinonimi":[],"tipo","via","ruolo","lacune","fonti":[F],
  "molecole":[{ "nome","sinonimi":[],"chembl","azione":"inibitore|agonista|…","stato","tipo":"farmaco|sperimentale|naturale","classe","note","avvisi","fonti":[F] }] }] }`

Ogni molecola ha almeno una fonte con identificativo verificabile; nessuna dose; nessun livello A–E (restano nelle schede patologia); `tipo` diverso da `farmaco` (o stato preclinico/sperimentale) mostra l'avviso preclinico. Il collegamento molecola → scheda patologia è calcolato dai nomi, non scritto a mano.
