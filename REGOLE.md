# Regole della piattaforma (bozza da confermare con Roberto)

1. **Ogni affermazione ha una fonte** (PMID, DOI, titolo del trattato, anno). Senza fonte verificabile non viene mostrata.
2. **Livelli di evidenza sempre visibili**:
   - **A** – RCT, revisioni sistematiche, meta-analisi, linee guida
   - **B** – studi clinici minori, osservazionali, case series
   - **C** – PRECLINICO (in vitro / animale): segnalato in evidenza, non dimostra efficacia nell'uomo
   - **D** – uso tradizionale (fitoterapia, medicine tradizionali, trattati storici): fonte storica, non prova di efficacia
   - **E** – omeopatia: riportata con fonte; l'evidenza generale è contesa (alcune revisioni trovano solo effetto placebo, altre concludono diversamente): la piattaforma riporta entrambe con le fonti e segnala l'assenza di prove sul singolo disturbo
3. **Le associazioni di molecole sono ipotesi** da valutare con medico/farmacista: mostrano sempre razionale, interazioni note, controindicazioni, lacune di conoscenza.
4. **Sicurezza prima di tutto**: interazioni, gravidanza, insufficienza epatica/renale, tossicità, dosi solo se riportate da una fonte citata.
5. **Onestà sui limiti**: dove le evidenze mancano o sono contrastanti, lo si scrive.
6. **Ricerca**: i dati nascono da ricerca reale (PubMed e altre fonti) fatta in sessione a ogni patologia inserita; nulla scritto "a memoria" senza verifica.
7. Lingua: italiano, termini italiani dove possibile.

8. **Conclusione obbligatoria per ogni patologia**: ogni scheda termina con un composto ipotetico da creare e testare per la ricerca di nuovi farmaci (formula concettuale, componenti, piano di test, criteri di arresto, rischi). È sempre dichiarato IPOTESI NON VALIDATA, mai per uso umano; nessuna dose.
9. **Prodotti naturali sempre inclusi**: composti, estratti, ibridi e principi attivi naturali (livello C/D) entrano sia nei composti sia nella conclusione, con fonte e con l'avviso preclinico.
10. **Fonti collegate**: i dati di altre piattaforme sono sempre mostrati con la loro origine (nome, commit, data) e restano *non verificati* dalla piattaforma; le fonti 'da verificare' del database d'origine restano segnalate. Ogni voce importata deve avere almeno una fonte.
11. **Laboratorio**: costruisce dossier di studio e propone da solo composizioni confrontando schede e fonti collegate (livello di evidenza, pertinenza, fonti, sicurezza). **Dosi**: mai calcolate né inventate; compaiono solo se documentate da una fonte citata (`dosi_documentate` con popolazione e PMID/DOI, oppure, solo per studi preclinici di livello C con una sola fonte, riportate nel testo dell'evidenza e marcate come non trasferibili all'uomo), sempre con la dicitura «dose studiata, non raccomandazione»; i dati preclinici sono segnalati come non trasferibili all'uomo; dove manca la fonte: «dose non documentata». Nessun rapporto tra componenti, nessun metodo di preparazione. Le schede di sola sicurezza (specie tossiche o psicoattive), le voci senza fonti, l'omeopatia (evidenza contesa), gli esiti negativi, gli interventi non farmacologici e i soli supporti (campo `escludi_proposte`) non entrano nelle proposte; i componenti equivalenti (`gruppo_alternative`) non si associano; le proposte ricordano di non assumere nulla di propria iniziativa. I controlli obbligatori non completati vanno sempre segnati nel dossier.
