# Pezzo 1: catalogo e regole dei colori. Piano di lavoro

Progetto di riferimento: [2026-11-12-nuova-versione-senza-ia-design.md](2026-11-12-nuova-versione-senza-ia-design.md), §6.3, §6.4, §7 e §8.

**Cosa produce questo pezzo:** la regola dei colori scritta con le sue fonti, il catalogo iniziale in italiano e il codice che dal catalogo calcola colore, spiegazione e punteggio. Nessuna schermata: quelle arrivano dal pezzo 2.

**Branch:** `feat/catalogo-colori`. Non tocca le schermate di oggi, quindi l'app continua a funzionare com'è.

**Regole del pezzo**
- Il codice del catalogo e delle regole sta in `app/src/catalog/` e non importa nulla di React Native né usa l'alias `@/`: così i test girano con Node senza altri strumenti, come già fa il server (`node --test`).
- Nessuna dipendenza nuova.
- Niente IA dentro l'app. Claude può aiutare a preparare la bozza dei contenuti, che poi viene controllata.

## Passi

Ogni passo si chiude con la sua verifica. I passi 1 e 5 si fermano per l'approvazione del proprietario.

### 1. Scrivere la regola dei colori con le fonti → **approvazione del proprietario**

File: `docs/regola-colori.md`, in italiano semplice.

Contiene:
- **I criteri**, ognuno con la sua fonte (titolo, anno, collegamento, e in una riga cosa dice): grassi saturi, fibre e fibre solubili, alimenti utili per l'LDL (avena e orzo, legumi, frutta secca, soia, steroli vegetali, olio d'oliva, pesce azzurro), grassi trans, carni lavorate.
- **Le soglie** per "basso · medio · alto" di grassi saturi e fibre, per porzione, e da dove vengono.
- **La tabella** che dagli attributi porta al colore (verde, giallo, arancione, rosso), con un esempio per ogni riga.
- **Le famiglie** (12–15) con il colore di ripiego per quando un alimento non è nel catalogo.
- **Cosa la regola non considera** e perché (es. colesterolo alimentare, se le fonti non sono concordi).

Fonti di partenza: linee guida ESC/EAS sulle dislipidemie, studi sulla dieta mediterranea (PREDIMED), studi sulla dieta Portfolio, pareri EFSA su beta-glucani e steroli. Ogni fonte va aperta e letta: nessuna citazione a memoria.

Verifica: il proprietario legge e approva. Finché non approva, i passi 3–6 usano la bozza e possono cambiare.

### 2. Definire la forma dei dati

File: `app/src/catalog/types.ts`.

- `Food` (alimento o piatto comune): id, nome, famiglia, porzione di riferimento, grassi saturi e fibre (basso · medio · alto), caselle (utile per l'LDL e quale, grassi trans, carne lavorata), alternativa migliore (facoltativa).
- `Meal` (pasto da piano): id, nome, tipo, ingredienti (alimento, quantità, reparto), diete compatibili, allergeni, tempo di preparazione, mesi di stagione, frase "cosa fa per il cuore".
- `Family`, `Source`, `Criterion`.
- I testi stanno in campi separati per lingua (`{ it: string; en?: string }`), così una seconda lingua si aggiunge senza rifare nulla.

Verifica: `npx tsc --noEmit` in `app/`.

### 3. Scrivere la regola in codice, con i test

File: `app/src/catalog/color.ts`, `app/test/color.test.ts`.

- `colorOf(food)` → colore, criteri che lo hanno determinato, fonti ereditate dai criteri.
- `whyOf(food)` → la riga "perché" in italiano, composta dai criteri.
- `colorOfFamily(family)`.
- I test si scrivono prima, uno per ogni riga della tabella del passo 1, più i casi limite (un alimento utile per l'LDL ma ricco di grassi saturi, un alimento senza dati).
- Si aggiunge lo script `"test": "node --test test/*.test.ts"` in `app/package.json`.

Verifica: `npm test` in `app/` passa; cambiando una soglia almeno un test fallisce.

### 4. Scrivere il punteggio, con i test

File: `app/src/catalog/score.ts`, `app/test/score.test.ts`.

- Punti per colore 100/75/50/25; colore di un pasto con più voci = media; punteggio del giorno con i pasti principali che contano doppio; punteggio della settimana come media dei soli giorni registrati; fasce 85/65/45.
- Test: giorno tutto verde = 100; giorno senza registrazioni = nessun punteggio (non zero); una pizza in una settimana buona lascia la settimana in verde o giallo.

Verifica: `npm test` passa.

### 5. Preparare il campione del catalogo → **approvazione del proprietario**

File: `app/src/catalog/data/foods.ts`, `meals.ts`, `families.ts`, `sources.ts`.

- Circa 50 alimenti e piatti, presi da tutte le famiglie e da tutti e quattro i colori, più 20 pasti da piano (5 per tipo).
- Gli attributi di ogni voce vengono dalle tabelle di composizione CREA (USDA dove CREA non ha il dato); la voce annota da quale tabella.
- Si genera un elenco leggibile (`docs/catalogo.md`: nome, colore, perché) per la revisione.

Verifica: il proprietario scorre l'elenco e segnala i colori che non lo convincono. Ogni segnalazione porta a correggere un attributo oppure la regola (e allora si torna al passo 1), mai a forzare il colore a mano.

### 6. Completare il catalogo

- Portare il catalogo a circa 300 alimenti e piatti e 150–200 pasti da piano.
- Copertura minima dei pasti, verificata da un test: per ogni combinazione di dieta (di tutto, vegetariano, vegano, pesce ma non carne) e stagione devono esserci abbastanza colazioni, pranzi, cene e spuntini per comporre una settimana senza ripetere pranzi e cene.
- Controllo a campione: 30 voci scelte a caso ricontrollate contro le tabelle di composizione.

Verifica: test di copertura e test di integrità (ogni voce ha famiglia e attributi validi; ogni ingrediente di un pasto esiste; ogni criterio ha almeno una fonte; nessun id doppio) passano.

### 7. Chiudere

- `npx tsc --noEmit`, `npx expo lint` e `npm test` in `app/`.
- Aggiornare `app/CLAUDE.md` con due righe: dove sta il catalogo e che il colore non si scrive mai a mano.
- Revisione del branch da una sessione nuova con la skill `code-reviewer`, poi unione in `main` quando il proprietario lo chiede.

## Cosa resta fuori da questo pezzo

- Il generatore del piano settimanale e la lista della spesa (pezzo 4): qui si preparano solo i dati che gli servono.
- Le frasi gentili del cuoricino dopo un pasto arancione o rosso (pezzo 4).
- Qualsiasi schermata.

## Cosa serve dal proprietario

- Approvare la regola (passo 1) e il campione (passo 5).
- Dire se ci sono piatti o abitudini italiane che vuole assolutamente nel catalogo.
