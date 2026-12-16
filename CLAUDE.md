# Regola obbligatoria e imprescindibile: leggere le istruzioni

Prima di qualsiasi lavoro, in OGNI sessione, leggi le regole nel repository
`rupi7800-blip/IstruzioniClaude` (CLAUDE.md, `.claude/`, REGOLE-DA-INCOLLARE.txt) e applicale.
Se non le trovi lì, cercale altrove (altri repository, file `/regole`, memoria).
Se non le trovi da nessuna parte, FERMATI e chiedi istruzioni a Roberto: non procedere.
Rispondi sempre in italiano.

# Regole di consumo e ruoli

- Sonnet gestisce la sessione principale: scrive codice e corregge bug.
- Ricerche nel repository, grep e test vanno ai sotto-agenti Haiku 5.5 (`search`, `grep`, `audit`),
  anche in parallelo, per mantenere il contesto principale snello.
- `audit` lavora in worktree isolato, così non tocca il branch di lavoro.
- Opus (`advisor`) è in stand-by: lo si invoca solo per decisioni chiave e per la firma finale dei diff.
  Non sprecare il suo contesto su lavoro di routine.
- Scelte rapide e deterministiche (scelta tool, percorso, retry) le decide direttamente Sonnet, senza sotto-agenti.

# Regole del progetto Galenica
Vedi `REGOLE.md` (livelli di evidenza A–E, fonti obbligatorie, sicurezza).

Ogni scheda patologia deve avere la sezione `conclusione` (composto ipotetico + piano di test) e includere prodotti naturali; vedi `REGOLE.md` punti 8 e 9.

Fonti collegate e Laboratorio: vedi `docs/COLLEGAMENTI.md` e `REGOLE.md` punti 10 e 11. Prima di concludere: `node tests/test-collegamenti.js` e `node tests/e2e.js <porta>` senza errori.
