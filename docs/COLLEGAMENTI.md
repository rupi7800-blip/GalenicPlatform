# Collegare altre piattaforme e database

La piattaforma può usare altre fonti come **database di ingredienti candidati** per progetti di ricerca su farmaci o integratori (schermata *Laboratorio*).

## Tre modi di collegare

1. **Piattaforma con adattatore** (oggi: *Manuale di Micologia*). I dati vengono convertiti nel formato della piattaforma e salvati come istantanea offline in `data/collegati/`. Per aggiornarla:
   ```bash
   git clone --depth 1 https://github.com/rupi7800-blip/Manuale-di-Micologia /percorso/manuale
   node scripts/sincronizza-manuale.js /percorso/manuale
   ```
   Nell'app il pulsante *Aggiorna da rete* rilegge i dati direttamente da GitHub per la sessione corrente (usa l'API pubblica; non salva nulla offline).
2. **Link da consultare**: solo indirizzo https e note; nessun dato importato.
3. **JSON importabile** (`galenica-import-v1`): qualunque piattaforma può esporre un file così. Il sito deve consentire l'accesso da altri domini (CORS).

## Formato `galenica-import-v1`

```json
{
  "formato": "galenica-import-v1",
  "fonte": { "id": "nome-breve", "nome": "Nome piattaforma", "url": "https://...", "licenza": "..." },
  "voci": [
    {
      "id": "voce-1", "nome": "Nome comune", "nome_scientifico": "Genere specie",
      "categoria": "pianta|fungo|alga|...", "area": "oncologico", "livello": "C",
      "sintesi": "Testo breve", "sintesi_evidenza": "Cosa dimostra la fonte",
      "principi_attivi": ["nome"], "meccanismi": ["testo"], "forme": ["estratto"],
      "tossicita": "Cosa si sa di tossicità e controindicazioni",
      "lacune": ["Cosa manca"], "solo_sicurezza": false,
      "fonti": [ { "tipo": "PMID", "rif": "12345678", "titolo": "...", "anno": "2020", "url": "https://..." } ]
    }
  ]
}
```

Regole di importazione (applicate dal codice, non dalla fiducia):
- ogni voce **deve avere almeno una fonte**, altrimenti è scartata;
- il livello di evidenza valido è A–E, altrimenti diventa **C** (preclinico);
- gli indirizzi non https vengono ignorati;
- tutto il testo importato è mostrato come testo, mai come codice;
- le voci importate restano **non verificate** dalla piattaforma e le loro fonti sono segnate *da verificare*;
- senza dati di tossicità, la scheda riporta il principio di precauzione.

## Sicurezza (obbligatoria)

- Le schede di **sola sicurezza** (es. *Amanita muscaria*, *Psilocybe cubensis*, o schede senza uso né evidenze) non si possono aggiungere al laboratorio.
- Il *Laboratorio* non produce dosi, rapporti né metodi di preparazione: produce un **dossier di studio** con ingredienti, evidenze, sicurezza, fonti, lacune e **controlli obbligatori** (identificazione di specie e lotto, tossicità, interazioni, fonti da verificare, quadro normativo farmaco/integratore, parere professionale). Quelli non completati sono segnati «NON COMPLETATO» nel dossier.
- Un composto o un integratore pensato qui resta un'**ipotesi di ricerca**: ogni prova su animali o persone richiede laboratori, comitati etici e autorizzazioni.

## Test

```bash
node tests/test-collegamenti.js        # logica (32 test, compresa la ricerca per bersaglio)
python3 -m http.server 8777 &          # poi:
node tests/e2e.js 8777                 # browser (31 controlli, richiede Playwright)
```

## Limiti del filtro delle dosi

`omettiDosi` toglie le quantità con unità (mg, g, ml, capsule, gocce, %…) dal dossier, ma è un filtro «migliore possibile», non una garanzia: rapporti («2:1») e dosi senza unità («due capsule») non sono riconosciuti. Prima di usare un dossier, rileggerlo. L'elenco delle specie di sola sicurezza è prudenziale e non esaustivo (non include i nomi comuni).

## Proposte automatiche del Laboratorio

Il pulsante «Genera proposte per l'obiettivo» confronta le schede della patologia scelta e le voci delle fonti collegate (pertinenza per `termini_ricerca`, migliore livello di evidenza, numero e verifica delle fonti) e costruisce tre ipotesi: base clinica documentata (livelli A/B, classi distinte), base clinica più candidati preclinici, esplorazione per nuovi composti. Per ogni componente mostra motivi, sicurezza, interazioni citate e le **dosi solo se documentate** (campo `dosi_documentate` della scheda: `testo`, `popolazione`, `fonti` come PMID; oppure dose riportata nel testo di un'evidenza che cita fonti). Esclusi: sola sicurezza, voci senza fonti, omeopatia (E). Le proposte sono ipotesi di ricerca non validate; le interazioni tra componenti restano da verificare.

Campi dati aggiuntivi: `gruppo_alternative` (opzioni equivalenti: una sola per proposta), `escludi_proposte` (motivo di esclusione: esito negativo, supporto, intervento non farmacologico). Le dosi da testo si leggono solo per studi preclinici (livello C) con una sola fonte.

## Ricerca per bersaglio (vista «Bersagli»)

- Catalogo: `data/bersagli.json` (formato `galenica-bersagli-v1`): bersaglio (gene, UniProt, ChEMBL, sinonimi) e molecole con azione, stato, classe, fonti. Il primo catalogo viene da ChEMBL 34 (meccanismi curati).
- Ricerca: per nome, gene, sinonimo, molecola o parola del meccanismo (italiano e inglese); in più corrispondenza testuale nelle schede e nelle fonti collegate (mai le voci di sola sicurezza).
- Se il bersaglio non c'è: «Prepara la ricerca per la sessione» genera il testo da incollare in sessione, con le regole e il formato di risposta, più i link di ricerca nelle banche dati.
- Risultato elaborato in sessione: si incolla in «Carica il risultato». Si scartano molecole senza fonte, sostanze tossiche o psicoattive, indirizzi non https; le dosi nei testi sono omesse. Resta sul dispositivo, segnalato come non verificato. Per renderlo permanente per tutti, va aggiunto a `data/bersagli.json` con fonti controllate.

**Elenco delle ricerche (vista «Bersagli»).** Ogni ricerca fatta viene ricordata nel dispositivo (chiave `galenica.bersagli.cercati`, al massimo 30, la più recente per prima, senza doppioni) e compare in un elenco a tendina «Cercati in precedenza»; sceglierne una voce rifà la ricerca. «Svuota l'elenco» lo cancella. I dati corrotti vengono ignorati.

**PDF dei risultati (vista «Bersagli»).** «Scarica il PDF di questa ricerca» e «Scarica il PDF di tutte le ricerche» (quelle dell'elenco «Cercati in precedenza») creano il file nel dispositivo con `pdf.js` (nessuna libreria, nessun dato inviato). Il PDF riporta avviso generale, bersagli, molecole con stato e avvisi, fonti con indirizzo, lacune, e segnala i risultati non verificati; usa gli stessi testi già ripuliti (nessuna dose). I caratteri fuori dal set Windows-1252 (per esempio lettere greche) sono trascritti o sostituiti da «?». Test: 34 di logica, 43 nel browser.
