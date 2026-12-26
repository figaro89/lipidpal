# LipidPal, nuova versione: tutto nel telefono, senza IA

Documento di progetto, 12/11/2026. Stato: **approvato dal proprietario il 12/11/2026**, comprese le scelte segnate [Proposta].

Legenda: **[Deciso]** = scelto dal proprietario durante il brainstorming. **[Proposta]** = scelta di chi ha scritto il documento, da confermare leggendo. **[A chi costruisce]** = libero, purché rispetti il resto.

## 1. Perché

Oggi LipidPal è costruita intorno al suo proprietario: chiede l'accesso, poi mostra cinque schede e una schermata Oggi con dieci blocchi. Tutto il valore passa da un coach IA che costa a ogni messaggio e va sorvegliato.

La nuova versione è per una persona diversa e deve essere facile da gestire per chi la vende.

**La persona [Deciso].** Ha dai 25 anni in su. Ha appena scoperto di avere il colesterolo alto, è agitata e teme di dover prendere la statina. Non sa quasi nulla dell'argomento. Trova l'app e deve essere amore a prima vista.

**Cosa deve provare, in ordine [Deciso].**
1. Rassicurazione: non è sola, c'è qualcosa che può fare.
2. Curiosità: poche cose spiegate bene.
3. Poche domande su come mangia.
4. Un piano alimentare suo, con cibi concreti, basato sulla ricerca.
5. Un viaggio: giorno dopo giorno cambia abitudini, imparando dai propri pasti.

**Il giro di ogni giorno [Deciso].** Vede cosa mangiare oggi → registra cosa ha mangiato → scopre cosa ha fatto di buono per il cuore.

## 2. Obiettivi, cose che non facciamo, cose da evitare

**Obiettivi**
- Dall'apertura al primo giorno di piano in circa due minuti, senza registrarsi.
- Una cosa alla volta: ogni schermata ha un'azione principale evidente.
- Nessun costo per utente e nessun server da tenere acceso per il percorso principale.
- Nessun dato sulla salute dei clienti fuori dal loro telefono (o dal loro spazio Google/iCloud).
- Ogni giudizio su un cibo è spiegabile e cita la fonte.

**Non facciamo (in questa versione)**
- Coach IA, quiz, notizie dalla ricerca: escono dall'app. **[Deciso]**
- Lettura automatica di foto di pasti o referti.
- Account, sincronizzazione tra dispositivi in tempo reale, versione web.
- Modifiche al server esistente (`server/`): resta nel repository com'è. Cosa farne si decide più avanti.
- Migrazione dei dati del proprietario dalla VPS alla nuova app. **[Proposta]** Gli esami si reinseriscono a mano.

**Da evitare anche se "funziona"**
- Far sentire in colpa. Un rosso o un punteggio basso non devono mai arrivare senza una frase gentile e un consiglio pratico. **[Deciso]**
- Promettere di evitare la statina, dare diagnosi, obiettivi personali di LDL o consigli sui farmaci. Il messaggio è: "l'alimentazione aiuta in ogni caso, con o senza farmaco; della terapia decidi con il tuo medico". **[Deciso]**
- Dire cose non sostenute da studi. Dove gli studi non sono concordi, l'app non prende posizione. **[Deciso]**
- Tornare a una schermata principale piena di blocchi di pari peso.

## 3. Strade considerate

| Strada | In breve | Esito |
|---|---|---|
| **1. Tutto nel telefono** | Catalogo, regole, piano, pasti e punteggio dentro l'app. Pagamenti dagli store. Niente server. | **Scelta [Deciso]** |
| 2. Regole sul server | Struttura di oggi senza IA: account, piano composto dal server, dati sul database. | Scartata: obbliga a registrarsi prima di vedere qualcosa e lascia al proprietario server, backup e dati sanitari di sconosciuti. |
| 3. Come la 2, più coach IA per chi paga | In più domande libere e foto dei pasti. | Scartata: tornano costi per messaggio, limiti da sorvegliare e rischio di risposte sbagliate. |

Perché la 1: è l'unica che toglie sia la schermata di accesso (amore a prima vista) sia il server (facile da gestire). Prezzo accettato: chi cambia telefono dipende dal backup; per aggiornare il catalogo serve un aggiornamento dell'app; il lavoro fatto sul server non serve a questa versione.

## 4. Gratis e a pagamento [Deciso]

| | Gratis | Premium |
|---|---|---|
| Benvenuto, domande, anteprima del primo giorno di piano **[Proposta]** | ✓ | ✓ |
| Guida ai cibi: cerca un alimento, vedi colore e perché | ✓ | ✓ |
| Piano della settimana | | ✓ |
| Cambiare un pasto del piano | | ✓ |
| Registrare cosa si è mangiato | | ✓ |
| Punteggio del giorno e della settimana | | ✓ |
| Lista della spesa | | ✓ |
| Esami e grafico LDL, traguardi | | ✓ |

- Prezzo **[Proposta]**: 4,99 € al mese, 39,99 € all'anno, prova gratuita di 7 giorni (come in `server/docs/piano-multiutente.md`).
- Si vende **solo** con gli abbonamenti di Google Play e App Store, tramite RevenueCat. **[Deciso]**
- Rimborsi: li gestiscono gli store. Quando un abbonamento finisce o viene rimborsato, il Premium si spegne da solo perché l'app chiede lo stato a RevenueCat. Nelle condizioni d'uso: "per i rimborsi rivolgiti allo store".
- Quando il Premium finisce **[Proposta]**: i dati restano sul telefono, le funzioni personali si bloccano e mostrano l'offerta; la guida resta. Se il cliente si riabbona ritrova tutto.

## 5. Il primo giorno [Deciso, testi indicativi]

1. **Benvenuto.** Niente accesso. Il cuoricino e tre schermate brevi:
   - "Il colesterolo alto è molto comune e non sei solo."
   - "Quello che mangi conta davvero, con o senza farmaci. Della terapia decidi con il tuo medico."
   - "Ti faccio qualche domanda e ti preparo un piano. Ci vogliono due minuti."
2. **Domande.** Una per schermata, risposta con un tocco:
   - Come mangi? (di tutto · vegetariano · vegano · pesce ma non carne)
   - C'è qualcosa che non puoi o non vuoi mangiare? (scelta multipla: lattosio, glutine, frutta secca, pesce, uova, soia, maiale…; l'elenco esatto nasce dal catalogo)
   - Quanti pasti fai al giorno? (3 · 4 · 5)
   - Quanto tempo hai per cucinare? (poco · normale · mi piace cucinare)
   - Conosci il tuo valore di LDL? (facoltativo, con data; serve solo per il grafico)

   Non si chiedono peso, età o farmaci.
3. **Anteprima.** "Ecco il tuo primo giorno": i pasti di oggi, scelti secondo risposte e stagione, ognuno con colore e una riga sul perché fa bene.
4. **Scelta.** "Vuoi tutta la settimana, la lista della spesa e il punteggio? Provalo gratis per 7 giorni." Chi rifiuta entra nella guida gratuita e può ripensarci in ogni momento. Le risposte restano salvate e si possono cambiare dalle impostazioni.

## 6. Le parti dell'app

### 6.1 Navigazione [Proposta]

Quattro schede: **Oggi · Cibi · Spesa · Progressi**. Impostazioni dall'ingranaggio in Oggi.
Per chi non ha il Premium, Oggi mostra l'anteprima e l'offerta; Spesa e Progressi mostrano una breve spiegazione e l'offerta. L'anteprima è sempre quella del primo giorno, ferma: non si rinnova ogni giorno, altrimenti il piano verrebbe regalato un giorno alla volta.

### 6.2 Oggi

Dall'alto in basso, e nient'altro:
1. Il cuoricino con una frase (saluto, incoraggiamento, o commento all'ultimo pasto).
2. I pasti di oggi dal piano, in ordine. Il prossimo da fare è in evidenza.
3. Il punteggio di oggi, piccolo, con accanto quello della settimana.

Per ogni pasto:
- **"Mangiato"**: un tocco, lo registra così com'è.
- **"Cambia"**: propone tre alternative dello stesso tipo, compatibili con le risposte e la stagione. **[Proposta: tre]**
- **"Ho mangiato altro"**: cerca nel catalogo (es. "pizza") e tocca. Se non c'è, sceglie una famiglia ("fritto", "dolce", "carne rossa", "legumi", "pesce"…), che ha un suo colore. **[Deciso il principio, Proposta le famiglie]**
- Si possono aggiungere cose in più (uno spuntino, una bevanda) con lo stesso meccanismo.

Dopo ogni registrazione il cuoricino dice **cosa quel pasto ha fatto per il cuore**, in una frase ("l'avena porta fibre che aiutano ad abbassare l'LDL"). Dopo un arancione o un rosso: frase gentile più consiglio ("capita; domani a colazione recuperi con l'avena"). Queste frasi sono scritte nel catalogo, non generate.

### 6.3 Colori e punteggio

**Colori [Deciso].** Verde = ottimo, giallo = un po' meno buono, arancione = al limite, rosso = non buono. Ogni alimento, piatto e famiglia del catalogo ha un colore, una riga di spiegazione e almeno una fonte. Toccando il colore si vede il perché e la fonte.

**Il colore si calcola, non si assegna a mano. [Proposta]** Ogni voce del catalogo ha pochi attributi semplici per porzione: grassi saturi (basso · medio · alto), fibre (basso · medio · alto) e alcune caselle (alimento utile per l'LDL, grassi trans, carne lavorata). La regola trasforma gli attributi in un colore e nella riga "perché". Gli attributi vengono da tabelle pubbliche di composizione degli alimenti (CREA per l'Italia, USDA per il resto). Così cambiare una soglia ricolora tutto il catalogo senza riscriverlo, e i test verificano la regola.

**Fonti. [Proposta]** Le fonti stanno sui criteri della regola (es. "le fibre solubili abbassano l'LDL" → studio). Ogni voce eredita le fonti dei criteri che la riguardano; non serve una citazione propria per ogni alimento.

**Pasti con più cose. [Proposta]** Un pasto del piano è una voce sola con il suo colore. Con "Ho mangiato altro" si possono aggiungere più voci allo stesso pasto (pasta, insalata, dolce): il colore del pasto è la media dei punti delle sue voci, e il cuoricino commenta il pasto nel suo insieme.

**Regola dei colori.** Scritta, uguale per tutti, pubblicata nell'app. Si basa su: grassi saturi, fibre, presenza di alimenti che la ricerca indica come utili per l'LDL (avena e orzo, legumi, frutta secca, soia, steroli vegetali, olio d'oliva, pesce azzurro) e di alimenti che lo peggiorano (grassi trans, carni lavorate). Le soglie precise sono il prodotto del pezzo 1 (§8) e vanno approvate dal proprietario. Fonti di partenza: linee guida europee ESC/EAS sulle dislipidemie, studi sulla dieta mediterranea, studi sulla dieta Portfolio.

**Punteggio [Deciso il principio, Proposta i numeri].**
- Punti per colore: verde 100, giallo 75, arancione 50, rosso 25.
- Punteggio del giorno: media dei punti dei pasti registrati; i pasti principali contano doppio rispetto a spuntini e aggiunte.
- Punteggio della settimana: media dei giorni in cui si è registrato almeno un pasto. Un giorno senza registrazioni non conta come zero.
- Colore del punteggio: 85 o più verde, 65–84 giallo, 45–64 arancione, sotto 45 rosso.
- In primo piano va la settimana, non il giorno: una pizza non rovina niente se il resto va bene. **[Deciso]**

### 6.4 Piano della settimana

- Si genera sul telefono dalle risposte, dalla stagione e dal catalogo. Va da lunedì a domenica e si rinnova ogni lunedì. **[Proposta]** La prima volta parte dal giorno corrente fino a domenica.
- Regole minime **[Proposta]**: rispetta tipo di dieta, esclusioni, numero di pasti e tempo per cucinare; usa solo pasti di stagione; solo pasti verdi o gialli; lo stesso pranzo o la stessa cena non si ripetono nella settimana; ogni giorno contiene almeno un alimento "utile per l'LDL".
- Stagionalità: mesi dell'Italia. **[Proposta]**
- Se il catalogo non ha abbastanza pasti per una combinazione di risposte, si allentano nell'ordine: stagione, poi ripetizioni. Mai dieta ed esclusioni.
- Niente calorie e niente quantità "da dieta": le porzioni sono indicative. Non è un piano dimagrante.

### 6.5 Guida ai cibi (gratis)

Ricerca per nome, elenco per famiglia e per colore. Ogni scheda: colore, perché, fonte, e un'alternativa migliore quando esiste ("al posto del burro: olio d'oliva").

### 6.6 Lista della spesa

Nasce dagli ingredienti del piano della settimana, sommati e raggruppati per reparto. Si spunta. Si possono aggiungere voci a mano. Si aggiorna quando si cambia un pasto.

### 6.7 Progressi

- **Punteggio**: settimana in corso e settimane passate.
- **Esami**: inserimento a mano di data e LDL (facoltativi HDL, totale, trigliceridi; unità mg/dL o mmol/L). Grafico dell'andamento. Nessun giudizio e nessun obiettivo personale.
- **Traguardi**: giorni di fila con almeno un pasto registrato, settimane verdi, primo esame inserito, prima lista della spesa completata… Coriandoli quando se ne guadagna uno, come oggi.

### 6.8 Il cuoricino

È la voce dell'app: rassicura al benvenuto, commenta i pasti, festeggia i traguardi. Si riusa `HeartBuddy` con i suoi umori.

### 6.9 Promemoria [Proposta]

Notifiche locali agli orari dei pasti, facoltative. Si propongono dopo il primo pasto registrato, non al primo avvio. Toccandole si apre Oggi.

## 7. Come è fatta

- **Base:** l'app Expo esistente in `app/` (Expo SDK 58, Expo Router, React Compiler). Si riusano tema, componenti (`ui.tsx`, `fun.tsx`, barra delle schede), i18n. **[Deciso: si resta su questa app]**
- **Si tolgono dall'app:** accesso (`login.tsx`, `supabase.ts`), chiamate al server (`api.ts`, `config.ts`), schede Coach e Scopri, permesso della fotocamera, dipendenze non più usate.
- **Mercato e lingue:** all'inizio si vende solo in Italia. **[Deciso]** I testi dell'app restano in italiano e inglese in `i18n.ts`, come oggi; il catalogo (alimenti, pasti, frasi del cuoricino) si scrive solo in italiano. Chi ha il telefono in un'altra lingua vede i menu in inglese e i cibi in italiano. La struttura del catalogo deve permettere di aggiungere una seconda lingua più avanti senza rifarlo.
- **Catalogo:** file di dati dentro l'app. Obiettivo iniziale **[Proposta]**: circa 300 alimenti e piatti comuni, 150–200 pasti da piano, 12–15 famiglie.
  - Alimento/piatto: nome, famiglia, attributi per il colore (§6.3), alternativa migliore.
  - Pasto da piano: nome, tipo (colazione, pranzo, cena, spuntino), ingredienti con quantità e reparto, tipi di dieta compatibili, allergeni, tempo di preparazione, mesi di stagione, colore, frase "cosa fa per il cuore", fonti.
  - Fonte: titolo, anno, collegamento.
- **Motore delle regole:** funzioni pure (stesse risposte + stessa settimana = stesso piano), con test automatici. È la parte dove un errore fa più danno.
- **Dati del cliente:** solo sul telefono (risposte, piano, pasti registrati, esami, lista, traguardi). **[A chi costruisce]** la tecnologia; deve rientrare nel backup automatico di Android e iOS.
- **"Cancella i miei dati"** nelle impostazioni: svuota tutto e torna al benvenuto.
- **Pagamenti:** SDK di RevenueCat, un solo diritto "premium", due prodotti (mensile, annuale) con prova di 7 giorni. Lo stato Premium viene da RevenueCat, con l'ultimo valore noto tenuto per l'uso senza rete.
- **Rete:** serve solo per acquisti e verifica dell'abbonamento. Tutto il resto funziona senza.
- **Controlli prima di dire "fatto":** `npx tsc --noEmit`, `npx expo lint` e i test del motore, in `app/`.

## 8. Pezzi e ordine

Si pianifica e si costruisce un pezzo alla volta, ognuno su un suo branch, rivisto prima di entrare in `main`.

| # | Pezzo | È finito quando |
|---|---|---|
| 1 | **Catalogo e regole dei colori** | Esistono la regola scritta con le fonti, il catalogo iniziale e i test che verificano la regola e che ogni voce abbia gli attributi necessari. Il catalogo iniziale è in italiano. Il proprietario ha approvato regola, fonti e campione del catalogo. |
| 2 | **Guida ai cibi** | Senza accesso, si cerca un alimento e si vede colore, perché e fonte. Sono spariti login, coach e Scopri. |
| 3 | **Benvenuto e domande** | Al primo avvio: tre schermate, domande, anteprima del primo giorno, offerta (ancora finta). |
| 4 | **Piano e giornata** | Piano settimanale, cambio pasto, registrazione, frasi del cuoricino, punteggio giorno e settimana, lista della spesa, esami, traguardi, promemoria. |
| 5 | **Pagamento** | Prova e abbonamento veri su Android; le funzioni Premium si bloccano e sbloccano da sole. |
| 6 | **Backup con Google o Apple** | Il cliente salva una copia nel proprio spazio e la ripristina su un altro telefono, anche di marca diversa. Mai su un server del proprietario. **[Deciso]** Meccanismo **[A chi costruisce]**; fino ad allora vale il backup automatico del telefono. Si spostano i dati, non l'abbonamento: quello comprato su App Store resta su iPhone, quello comprato su Google Play resta su Android. **[Deciso]** Se ne riparla più avanti. |
| 7 | **iPhone** | L'app gira e si compra su iPhone come su Android. |

Il pezzo 4 è il più grande: in fase di pianificazione si può dividere (piano e registrazione prima; spesa, esami e traguardi dopo).

## 9. Rischi e cose aperte

- **Nessun professionista ha rivisto catalogo e regole.** Il proprietario oggi non ha un dietista, nutrizionista o medico di riferimento. Le fonti citate riducono il rischio, non lo tolgono. Consigliato trovarne uno prima degli store; non blocca la costruzione.
- **Il catalogo è lavoro di contenuto, non di codice.** La bozza può essere preparata con l'aiuto di Claude. Il proprietario approva la regola, le fonti e un campione del catalogo (una cinquantina di voci scelte tra tutte le famiglie), non ogni singola voce. Gli attributi delle altre voci si controllano a campione contro le tabelle di composizione.
- **Durante i lavori il proprietario continua a usare l'app di oggi.** L'APK già installato e il server sulla VPS non vengono toccati e restano funzionanti. Dal pezzo 2 in poi `main` contiene la nuova app, che fino al pezzo 4 non ha ancora piano e registrazione dei pasti.
- **Avvertenza sanitaria.** "LipidPal non è un medico" va mostrato nel benvenuto e nelle impostazioni.
- **A carico del proprietario, fuori dal codice:** account sviluppatore Google Play e Apple, account RevenueCat, forma per incassare (partita IVA o società) e aspetti fiscali con un commercialista, verifica del marchio "LipidPal", privacy policy e condizioni d'uso su una pagina web con dominio vero (gli store la chiedono anche se i dati restano sul telefono).
- **Server e VPS di oggi:** non toccati da questo progetto. Decidere più avanti se spegnerli.
