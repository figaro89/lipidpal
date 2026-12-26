# Revisione dell'architettura di LipidPal (11/11/2026)

Domanda: *cosa si rompe, costa troppo o è rischioso per legge quando LipidPal va sul Play Store con ~1.000 utenti, un piano gratuito e uno a pagamento? E qual è la soluzione più semplice per ciascun problema?*

## In breve

1. **La struttura va bene così:** un server, un database, un'app. Per 1.000 utenti non serve niente di più complicato.
2. **Il rischio più grosso sono i costi:** oggi ogni messaggio usa Opus e il tetto di spesa è uno solo per tutti. Un solo utente può spegnere il coach a tutti, e un utente gratuito può costare più di quanto paga uno Premium.
3. **I dati non hanno un backup:** il database vive solo sul disco della VPS. Se si rompe la VPS si perde tutto.
4. **Mancano tre cose obbligatorie:** consenso esplicito per i dati sanitari, pagamenti con Google Play, dominio vero (con privacy policy e pagina per cancellare l'account).
5. **Prima del lancio servono circa 2–3 settimane di lavoro.** I costi fissi restano sotto i 5 €/mese più l'IA.

## Problemi trovati

### Prima del lancio

**1. Il coach costa troppo: usa sempre Opus.**
- *Prove:* `MODEL` predefinito `claude-opus-5-5` (`server/src/main.ts:37`, `server/.env.example`). Prezzi in `server/src/policy.ts:19-23`: Opus costa 40 volte Haiku. Sulla VPS, il 9/11 ogni chiamata a Claude è costata in media 0,035 $, e un messaggio può farne diverse (fino a 15, `agent.ts:272`). Con 5 messaggi al giorno, un utente gratuito costerebbe circa 5–10 $/mese. Di un abbonamento a 4,99 € restano circa 3,50 € (IVA 22% e 15% a Google).
- *Soluzione:* il modulo `tiers.ts` già descritto nel piano (§2.4): Haiku per la chat, Sonnet solo per Premium e lavori settimanali, quote giornaliere controllate prima di chiamare Claude. Non serve inventare nulla.
- *Lavoro:* 2–3 giorni. *Costo:* risparmia più del 90% della spesa IA.

**2. Un solo utente può spegnere il coach a tutti.**
- *Prove:* se `USER_MONTHLY_LIMIT_USD` non è impostato, vale quanto il tetto globale (`main.ts:19`). Quando il tetto globale (20 $) è raggiunto, il coach si ferma per tutti, anche per chi paga (`agent.ts:257-261`). L'unico avviso è una riga nel log.
- *Soluzione:* tetti diversi per piano (0,50 $ gratuito, 3 $ Premium, come nel piano). Avviso su Telegram al proprietario quando il totale arriva all'80% e al 100%: il bot esiste già.
- *Lavoro:* mezza giornata.

**3. Cancellare l'account cancella anche i costi.**
- *Prove:* `usage` è tra le tabelle dell'utente (`db.ts:14`) e sparisce con la cancellazione (`db.ts:246`). Il totale del mese si calcola su quelle righe (`db.ts:272`). Risultato: un utente si cancella, si riregistra e ha di nuovo tutto il budget. E il tetto globale "dimentica" quei soldi già spesi.
- *Soluzione:* alla cancellazione, i costi restano in forma anonima (senza `user_id`), oppure in una tabella giornaliera senza dati personali.
- *Lavoro:* poche ore.

**4. Nessun backup del database.**
- *Prove:* Postgres sta nel volume `pg-data` sulla stessa VPS (`server/compose.yaml`). Il crontab della VPS non ha backup (ci sono solo i lavori di un altro progetto). Il backup è solo un comando da lanciare a mano (`server/CLAUDE.md`). Oggi il database pesa 8 MB.
- *Soluzione:* un `pg_dump` ogni notte con cron, cifrato e copiato fuori dalla VPS (Backblaze B2 o simili, meno di 1 €/mese a questi volumi). Conservare 30 giorni. Una volta al mese, provare il ripristino su un database vuoto. Vedi ADR-1.
- *Lavoro:* mezza giornata.

**5. Dominio provvisorio `sslip.io`.**
- *Prove:* l'URL `https://cuore.187-124-164-23.sslip.io` contiene l'indirizzo IP della VPS ed è scritto nell'app e nelle impostazioni di Supabase (`/auth/callback`). Se la VPS cambia, ogni app installata smette di funzionare. Google Play vuole inoltre una privacy policy e una pagina web per chiedere la cancellazione dell'account: su sslip non sono credibili.
- *Soluzione:* comprare un dominio (es. `lipidpal.app`) e puntarlo alla VPS. Metterlo nell'app **prima** della prima versione sul Play Store. Lì vanno anche la privacy policy e la pagina per la cancellazione.
- *Lavoro:* 1 giorno. *Costo:* 10–15 €/anno.

**6. Dati sanitari: manca il consenso esplicito.**
- *Prove:* LDL, esami e pasti sono dati sanitari (art. 9 GDPR): serve un consenso esplicito e la prova di averlo raccolto. Nel codice non ci sono né la tabella `consents` né l'onboarding (`USER_TABLES` in `db.ts:14`; schermate in `app/src/app/`). Quello che c'è già, ed è fatto bene: `/api/export` (`web.ts:100`) e `DELETE /api/account`, che cancella a cascata e cancella anche l'utente Supabase (`web.ts:104`, `auth.ts:67`). L'esportazione però non si può aprire dall'app: in `settings.tsx` c'è solo la cancellazione.
- *Soluzione:* una schermata di consenso al primo accesso, salvata con versione del testo e data; un pulsante "esporta i miei dati" nelle impostazioni; privacy policy che elenca chi tratta i dati (Anthropic negli USA, Supabase, il fornitore della VPS, Google). Firmare i DPA con Anthropic e Supabase. Verificare in che paese si trovano la VPS e il progetto Supabase. Una DPIA breve (è obbligatoria per i dati sanitari) e un parere legale su testi e disclaimer.
- *Lavoro:* 2–3 giorni di codice; il lavoro legale va a parte.

**7. Pagamenti non ancora costruiti.**
- *Prove:* niente `subscriptions`, niente `isPremium`, niente RevenueCat nell'app (`app/package.json`). Google obbliga a usare Play Billing per gli abbonamenti digitali.
- *Soluzione:* RevenueCat con webhook verso il server, come nel piano (§2.5). Vedi ADR-3. Per incassare serve una forma fiscale (partita IVA o società).
- *Lavoro:* 3–5 giorni più i test con account di prova Play. *Costo:* gratis fino a circa 2.500 $/mese di incassi.

**8. Accesso via email: Supabase gratuito ne manda pochissime.**
- *Prove:* il link via email usa il servizio email incluso in Supabase (`app/src/lib/supabase.ts:133`). Sul piano gratuito è limitato a pochi messaggi all'ora per tutto il progetto, e i modelli non si modificano (`CLAUDE.md`). Il giorno del lancio la maggior parte dei link non arriverebbe.
- *Soluzione:* collegare un SMTP esterno in Supabase (Resend o Brevo, gratis fino a qualche centinaio di email al giorno). Di solito questo permette anche di modificare i testi delle email: da verificare. Google e Apple non hanno questo limite.
- *Lavoro:* 1–2 ore.

### Entro i primi mesi

**9. Non te ne accorgi quando il server si ferma.**
- *Prove:* c'è `/healthz` (`web.ts:213`) ma nessuno lo controlla. Gli errori finiscono solo nei log di Docker (`web.ts:242`).
- *Soluzione:* un controllo esterno gratuito (UptimeRobot o Healthchecks.io) su `/healthz` che avvisa su Telegram o via email. Per i crash dell'app, Sentry gratuito quando servirà.
- *Lavoro:* 1 ora.

**10. Una sola VPS, condivisa con altri progetti.**
- *Prove:* sulla VPS girano 12 container, tra cui Coolify e un progetto di trading (crontab). 2 CPU, 8 GB, disco al 32%. Se la VPS si ferma, si ferma tutto.
- *Soluzione:* per 1.000 utenti va accettato: una seconda macchina raddoppia costi e lavoro. Bastano backup esterni (punto 4), il controllo (punto 9) e una procedura scritta per ricreare tutto su una VPS nuova in meno di 2 ore. Si ripensa quando gli utenti paganti superano qualche centinaio.

**11. Aggiornamenti dell'app.**
- *Prove:* oggi l'APK si installa a mano (`app/CLAUDE.md`). `expo-updates` non c'è (`app/package.json`), quindi ogni correzione richiede una nuova versione sul Play Store, con revisione di Google. Le versioni vecchie restano installate per settimane.
- *Soluzione:* da subito, il server non deve rompere le API usate dalle versioni vecchie (aggiungere campi, mai toglierli). Più avanti si può aggiungere EAS Update per correggere i testi e la logica senza passare dal Play Store.

### Più avanti

**12. Spostare il database su Supabase o un Postgres gestito:** solo se i backup diventano faticosi o se serve un'altra macchina (ADR-1). **13. Abusi del piano gratuito** con tanti account: prima bastano le quote basse e la conferma email; Play Integrity solo se l'abuso si vede davvero nei costi.

## Decisioni aperte (ADR)

### ADR-1: Dove sta il database
- **Stato:** Proposta. **Contesto:** il piano consiglia Supabase (UE), ma oggi Postgres gira sulla VPS e il codice funziona con entrambi (`DATABASE_URL`). Supabase gratuito non ha backup e ha 500 MB; con i backup costa 25 $/mese.
- **Decisione:** **restare su Postgres sulla VPS**, con backup notturni cifrati fuori dalla VPS e una prova di ripristino ogni mese.
- **Perché:** costa circa 1 €/mese invece di 25 $. Il database è piccolo (8 MB oggi, meno di 1 GB per 1.000 utenti). Le query restano veloci perché database e server sono sulla stessa macchina. Spostarlo dopo è un `pg_dump` + `pg_restore`.
- **Cosa si accetta:** i backup sono responsabilità tua, e se la VPS si rompe si perdono fino a 24 ore di dati. La VPS deve stare nell'UE.
- **Da rivedere se:** la VPS non è nell'UE, salta un backup, o gli incassi superano circa 100 €/mese.

### ADR-2: Cosa ricevono gli utenti gratuiti
- **Stato:** Proposta. **Contesto:** ogni messaggio costa. Le opzioni sono: niente coach per i gratuiti (solo diario e quiz), coach limitato, oppure coach completo con pochi messaggi.
- **Decisione:** **coach su Haiku, 5 messaggi e 1 foto al giorno, tetto di 0,50 $/mese**, come nel piano.
- **Perché:** il coach è ciò che convince a pagare. Su Haiku un utente gratuito attivo costa centesimi al mese, quindi anche con 1.000 gratuiti la spesa resta sotto i 50 $/mese.
- **Cosa si accetta:** risposte un po' meno ricche per i gratuiti.
- **Da rivedere:** dopo aver misurato il costo vero di 20 conversazioni reali (fase F2 del piano).

### ADR-3: Come si incassano gli abbonamenti
- **Stato:** Proposta. **Opzioni:** Play Billing collegato direttamente al server, oppure RevenueCat.
- **Decisione:** **RevenueCat.**
- **Perché:** gestisce rinnovi, prove gratuite, rimborsi e la verifica degli acquisti, e avvisa il server con un solo webhook. Fatto in casa, sarebbero settimane di lavoro e casi limite difficili da provare da soli. Funzionerà anche su iOS.
- **Cosa si accetta:** un fornitore in più, e l'1% oltre i 2.500 $/mese di incassi.

## Prossime revisioni consigliate

- **Revisione del backend: sì**, dopo i punti 1–3, 6 e 7. Da guardare: quote e scelta del modello, conteggio dei costi (anche con chiamate in parallelo e alla cancellazione), webhook RevenueCat (verifica del segreto, eventi doppi o fuori ordine), registrazione dei consensi, limiti sulle richieste (`/api/chat` accetta 12 MB), API compatibili con le versioni vecchie dell'app.
- **Revisione dell'app: sì, ma più leggera**, dopo l'onboarding e il paywall. Da guardare: consenso prima di qualsiasi dato sanitario, esportazione e cancellazione raggiungibili, messaggi chiari quando la quota finisce, risposte lunghe del coach (timeout a 180 s in `app/src/lib/api.ts:154`), comportamento senza rete.
