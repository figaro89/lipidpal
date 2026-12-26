# Piano tecnico: da app personale a app multiutente sul Play Store

Stato di partenza (novembre 2026):
- `diet-assistant`: backend Node con un solo utente. Usa SQLite, un token fisso e Opus per tutto.
- `app/` (LipidPal): app Expo che si collega con URL + token.

Obiettivo: chiunque scarica l'app, si registra con email e password e usa un piano **Gratuito** o **Premium** mensile. I costi dell'IA restano sotto controllo per ogni singolo utente.

> Regola che non cambia: **il server decide**. Chi è l'utente, cosa può fare, quale modello usa e quanto può spendere si stabilisce lato server. L'app mostra soltanto.

---

## 0. Decisioni (raccomandazione in grassetto)

| Tema | Opzioni | Scelta consigliata e perché |
|---|---|---|
| Registrazione e login | Supabase Auth · Firebase Auth · fatto in casa | **Supabase Auth**: email+password, conferma email, reset password, login Google. Le password non passano mai dal nostro codice |
| Database | Postgres su Supabase (UE) · Postgres sulla VPS | **Supabase, regione Francoforte**: backup automatici, dati in UE (GDPR), regole di accesso per riga (RLS) |
| Pagamenti | Google Play Billing diretto · RevenueCat | **RevenueCat**: gestisce rinnovi, prove gratuite, rimborsi e avvisa il server. Gratis fino a circa 2.500 $/mese di incassi |
| Server dell'agente | VPS attuale · servizio gestito | **VPS attuale** all'inizio, nello stesso container di oggi. Si sposta quando gli utenti crescono |
| Istanza personale attuale | migrarla · lasciarla | **Lasciarla com'è.** Il multiutente è un deploy nuovo; la tua istanza privata resta separata |
| Telegram | per tutti · solo tu | **Tolto del tutto** (novembre 2026): tutto passa dall'app, con le sue notifiche |

Da decidere da te: prezzo (proposta 4,99 €/mese, 39,99 €/anno), durata della prova (proposta 7 giorni), forma per incassare (partita IVA o società), verifica che il nome "LipidPal" sia libero come marchio.

---

## 1. Architettura finale

```
App Android (Expo)
 ├─ login/registrazione ──────────► Supabase Auth  (rilascia un JWT)
 ├─ acquisto abbonamento ────────► Google Play ──► RevenueCat ──webhook──┐
 └─ tutte le altre chiamate ─ JWT ─► Backend diet-assistant (VPS, HTTPS)  │
                                     ├─ verifica JWT → user_id           │
                                     ├─ legge il piano dell'utente ◄─────┘
                                     ├─ controlla quote e budget
                                     ├─ sceglie il modello (Haiku/Sonnet)
                                     ├─ Claude + strumenti limitati a user_id
                                     └─ Postgres (Supabase, UE)
Lavori pianificati sul backend:
  - notizie: una ricerca ogni 6 h, condivisa da tutti
  - revisione studi: una volta a settimana, condivisa da tutti (Sonnet)
  - proposte personali: settimanali, solo Premium (Sonnet)
```

---

## 2. Modifiche al backend (`diet-assistant`)

### 2.1 Database: da SQLite a Postgres con `user_id`
- Riscrivere `src/db.ts` (114 righe) con la libreria `postgres`. Le funzioni restano le stesse, ma ognuna riceve `userId`.
- **Tabelle per utente**, con `user_id uuid not null` più indice:
  - `messages`, `meals`, `labs`, `memory`, `plans`, `proposals`;
  - `shopping`, `quiz_answers`, `usage`, `settings` (che diventa `user_settings`).
- **Tabelle condivise:** `evidence` (revisione globale), `news_cache`.
- **Tabelle nuove:**
  - `profiles` (user_id, nome, fuso orario, onboarding completato);
  - `consents` (user_id, tipo, versione testo, data): prova del consenso GDPR;
  - `subscriptions` (user_id, entitlement, scadenza, ultimo evento RevenueCat);
  - `daily_quota` (user_id, giorno, messaggi, foto, costo_usd).
- Ogni chiave esterna verso l'utente con `on delete cascade`: cancellare l'account cancella tutto.
- **RLS attiva** come seconda linea di difesa. Il backend filtra già per `user_id`; se un giorno sbaglia, il database blocca comunque.

### 2.2 Autenticazione
- Al posto del `WEB_TOKEN`: header `Authorization: Bearer <JWT Supabase>`, verificato con le chiavi pubbliche di Supabase (libreria `jose`). Da lì si ricava `user_id`.
- `user_id` arriva **solo** dal JWT, mai dal corpo della richiesta né dal modello.
- La pagina web `/` e il login via `?token=` spariscono dal deploy pubblico.

### 2.3 L'agente diventa per utente
- `createAgent` resta unico, ma `chat(userId, text, image)` costruisce gli strumenti **legati a quell'utente**: `log_meal`, `read_log` e gli altri lavorano solo sui suoi dati.
- Una coda per utente (i suoi messaggi in ordine) e un limite globale di chiamate contemporanee (es. 8), così un picco non satura tutto.
- Il prompt di sistema resta in cache, uguale per tutti. Il contesto personale (piano, esami, memoria) va dopo il punto di cache.

### 2.4 Scelta del modello e costi
Nuovo modulo `src/tiers.ts`, una tabella decide tutto:

| Compito | Gratuito | Premium |
|---|---|---|
| Chat coach, registrazione pasti | Haiku, effort basso | Haiku, effort medio |
| Foto del piatto | Haiku | Haiku |
| Primo piano personale | Haiku (una volta) | Sonnet |
| Rigenerare piano / spesa settimanale | — (bloccato) | Sonnet |
| Ricerca web (`web_search`) | no | sì, max 3 per messaggio |
| Proposte settimanali dagli studi | no | Sonnet, 1 per settimana |
| Revisione globale degli studi | Sonnet, 1 volta a settimana per tutti | ↑ condivisa |

Quote controllate **prima** di chiamare Claude:

| Limite | Gratuito | Premium |
|---|---|---|
| Messaggi al giorno | 5 | 40 (anti-abuso) |
| Foto al giorno | 1 | 15 |
| Budget IA al mese | 0,50 $ | 3 $ |

- Superata la quota, risposta chiara ("Hai finito i messaggi di oggi…"); nell'app compare il paywall.
- Superato il budget Premium: si resta su Haiku per tutto fino al mese dopo.
- Opus non si usa da nessuna parte nella versione pubblica.
- Da verificare in fase 2: che Haiku supporti gli strumenti server (`web_search`) e il thinking adattivo come oggi. Altrimenti la ricerca web passa a Sonnet.

### 2.5 Abbonamenti
- `POST /webhooks/revenuecat`: verifica il segreto nell'header e aggiorna `subscriptions`. Gestisce gli eventi di acquisto, rinnovo, disdetta, scadenza e rimborso.
- `isPremium(userId)` = c'è un entitlement `premium` con scadenza futura. È l'unica funzione che decide il piano.
- Nell'app, RevenueCat usa come `appUserID` lo stesso `user_id` di Supabase.

### 2.6 Endpoint nuovi o cambiati
- `GET /api/me`: profilo, piano, quote rimaste.
- `POST /api/onboarding`: questionario iniziale più consensi.
- `GET /api/export`: tutti i dati dell'utente in JSON (diritto GDPR).
- `DELETE /api/account`: cancella i dati e l'utente Supabase. Obbligatorio per Google Play.
- Tutti gli endpoint esistenti restano, filtrati per `user_id`.

### 2.7 Privacy nel codice
- Nei log solo id e costi: mai testo dei messaggi né immagini.
- Le foto non vengono salvate: si analizzano e si buttano (come oggi).
- Accordo sul trattamento dati (DPA) con Anthropic e Supabase.

---

## 3. Modifiche all'app (`app/`)

- **Schermate nuove:**
  - `login`, `registrati`, `password dimenticata` (con `@supabase/supabase-js` e la sessione in SecureStore);
  - `onboarding` in 3 passi: consenso dati sanitari, poi LDL/obiettivi, poi orari dei pasti;
  - `premium` (paywall): `react-native-purchases` + `react-native-purchases-ui` di RevenueCat.
- `connect.tsx` va eliminata; `src/lib/api.ts` usa il JWT di Supabase al posto del token.
- **Impostazioni:**
  - gestisci abbonamento (link a Google Play);
  - esporta dati;
  - **elimina account**;
  - privacy policy;
  - disclaimer medico.
- Contatore "messaggi rimasti oggi" nella chat del Coach (Gratuito).
- **Build:** RevenueCat è un modulo nativo e non gira in Expo Go. Serve una *development build* EAS (gratuita) per provarla sul telefono.

---

## 4. Fasi, con il criterio di "fatto"

| Fase | Contenuto | Fatto quando |
|---|---|---|
| **F0 – Account** | Progetto Supabase UE, account Expo, Google Play Console (25 $), RevenueCat, dominio vero (sslip non va bene per la privacy policy) | Tutti gli account esistono; chiavi nel `.env` della VPS |
| **F1 – Multiutente** ✅ codice pronto (9/11/2026), non ancora in produzione | Postgres + `user_id` + JWT + agente per utente + export/cancellazione. Tutti Gratuito, niente pagamenti | **Test di isolamento**: per ogni endpoint, l'utente A non vede né modifica dati di B. Cancellare l'account non lascia righe |
| **F2 – Costi** | `tiers.ts`, quote, budget, revisione studi globale | Test: il 6° messaggio gratuito viene rifiutato senza chiamare Claude. Il costo medio di 20 conversazioni reali è sotto le stime |
| **F3 – App** | Login, onboarding, consensi, impostazioni, dev build EAS | Ti registri da zero sul telefono, usi l'app ed elimini l'account |
| **F4 – Pagamenti** | RevenueCat + abbonamenti Play + paywall + webhook | Acquisto con account di test Play: Premium si sblocca. La disdetta riporta a Gratuito entro il rinnovo |
| **F5 – Conformità e test chiuso** | Privacy policy, dichiarazione app salute, DPIA, disclaimer, revisione legale; test chiuso con **≥12 tester per 14 giorni** | Google approva l'accesso alla produzione |
| **F6 – Lancio** | Pubblicazione, monitoraggio costi per utente, backup verificati | Primo utente sconosciuto che paga 🎉 |

F1 e F2 si possono fare subito, senza spendere nulla e senza toccare la tua istanza personale.

---

## 5. Costi fissi stimati

| Voce | Costo |
|---|---|
| VPS | quella che hai già |
| Supabase | gratis all'inizio; 25 $/mese con backup giornalieri (consigliato al lancio) |
| RevenueCat | gratis fino a ~2.500 $/mese di incassi, poi 1% |
| Google Play | 25 $ una volta + 15% sugli abbonamenti |
| Expo EAS | gratis (build in coda), opzionale a pagamento |
| Dominio | ~10–15 €/anno |
| IA | ~0,20–0,40 €/mese per utente Gratuito attivo, ~1–2 €/mese per Premium (stime da misurare in F2) |

---

## 6. Rischi da tenere d'occhio

- **Dispositivo medico (MDR):** testi di app e store mai "cura", "diagnosi", "terapia". Il coach rinvia al medico (già nelle regole attuali).
- **Abusi del piano gratuito** (account multipli): conferma email obbligatoria e quote basse. Se serve, Play Integrity in seguito.
- **Prompt injection da contenuti esterni:** restano le difese attuali (testi esterni recintati, memoria solo da frasi dell'utente, modifiche al piano solo con conferma).
- **Costi imprevisti:** budget per utente più un tetto globale mensile che spegne le funzioni IA se superato, con un avviso a te.
