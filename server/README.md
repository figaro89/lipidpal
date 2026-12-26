# Diet assistant

Un assistente personale per abbassare il colesterolo LDL con l'alimentazione. Lavora dentro l'app: tiene il diario, prepara e aggiorna il piano alimentare e ogni settimana controlla le nuove evidenze scientifiche. Riprende i principi di [Nod](../../nod), ma fa solo questo.

Non è un medico: niente diagnosi, target personali o consigli sui farmaci. Le regole cliniche sono in [prompts/cholesterol-nutrition.md](prompts/cholesterol-nutrition.md).

## Come funziona

| Parte | File | Cosa fa |
|---|---|---|
| Agente | `src/agent.ts` | Claude (Messages API + tool runner) con strumenti dedicati: `log_meal`, `read_log`, `save_lab`, `remember`, `save_plan`, `set_checkins`, `search_literature`, più `web_search`/`web_fetch` limitati alle fonti ufficiali |
| Proposte | `src/proposals.ts` | Approvare o rifiutare una proposta; se non si riesce ad applicarla torna "in attesa" |
| Regole | `src/policy.ts` | Controlli lato server: memoria solo da tue citazioni, dati esterni come dati, costo per richiesta |
| Scheduler | `src/main.ts`, `src/schedule.ts` | Revisione delle evidenze una volta a settimana: gli studi vanno nelle notizie dell'app (Scopri), le proposte e il riassunto al proprietario (schermata Piano e chat del coach). I promemoria sui pasti li programma l'app sul telefono |
| Fonti | `src/literature.ts` | Europe PMC (PubMed, Cochrane, …) via API, senza browser |
| Web | `src/web.ts`, `public/index.html` | API per l'app (e pagina web per l'installazione personale), più `/api/me`, `/api/export`, `DELETE /api/account` |
| Accesso | `src/auth.ts` | Utenti Supabase (JWT verificato con le chiavi del progetto) e/o il token personale `WEB_TOKEN` |
| Dati | `src/db.ts` | Postgres; ogni riga personale ha `user_id` e si raggiunge solo da `db.user(id)` |

Garanzie, applicate dal server e non dal modello:

- **Ognuno i suoi dati.** L'utente arriva solo da un token verificato (mai dal corpo della richiesta o dal modello); ogni query filtra per `user_id`. Un test controlla ogni endpoint con due utenti.
- **Il piano lo approvi tu.** La revisione settimanale può solo proporre modifiche; le approvi o rifiuti dall'app, nella schermata Piano.
- **La memoria impara solo da te.** Un fatto si salva solo se cita parole tue da un messaggio recente.
- **Fonti come dati.** Articoli e pagine web arrivano al modello marcati come dati esterni; la ricerca web è limitata a un elenco di domini ufficiali (`ALLOWED_DOMAINS` in `src/agent.ts`).
- **Piani e tetti di spesa** (`src/tiers.ts`). Gratuito: Haiku, 5 messaggi e 1 foto al giorno, 0,50 $ al mese. Premium: Sonnet, 3 $ al mese, poi Haiku fino al mese dopo. Le quote si controllano prima di chiamare Claude. Il proprietario è Premium. `MONTHLY_LIMIT_USD` è il tetto per tutti insieme: il proprietario vede nell'app (`/api/me`) la spesa di tutti, con un avviso dall'80% e la pausa al 100%; nessun altro vede questi numeri. I modelli si possono cambiare con `MODEL_HAIKU` e `MODEL_SONNET` (facoltativi, vedi `.env.example`). Se Claude non risponde (errore, rete, chiave rifiutata), il messaggio torna nella quota del giorno; una proposta approvata che non si riesce ad applicare torna "in attesa".
- **I costi restano.** Cancellando un account, le sue righe di spesa restano senza `user_id` e senza dettagli, così il totale del mese non si azzera.

## Configurazione

1. Copia `.env.example` in `.env` e compila `ANTHROPIC_API_KEY` e `WEB_TOKEN` (`openssl rand -hex 32`) e/o `SUPABASE_URL`.
2. `OWNER_USER_ID` è il proprietario: piano Premium, vede la spesa di tutti nell'app e riceve le proposte della revisione settimanale.

## Avvio locale

Richiede Node.js 24 o più recente e un Postgres raggiungibile da `DATABASE_URL`.

```bash
npm install
npm start
```

La pagina web è su `http://127.0.0.1:4320/?token=<WEB_TOKEN>`.

## Avvio con Docker (VPS)

```bash
docker compose up -d --build
```

Il compose avvia anche Postgres (volume `pg-data`, rete interna). La porta dell'app è legata a `127.0.0.1:4320`.

Dalla prima versione (SQLite nel volume `diet-data`) i dati si copiano una volta sola nell'utente proprietario:

```bash
docker compose exec app node --disable-warning=ExperimentalWarning src/import-sqlite.ts /data/diet.db
```

Backup del database:

```bash
docker compose exec -T db pg_dump -U diet -d diet --format=custom > diet-backup.dump
```

Per l'app pubblica `DATABASE_URL` punta a Supabase (regione UE) e il servizio `db` non serve. Il piano completo è in [docs/piano-multiutente.md](docs/piano-multiutente.md).

## Controlli

```bash
npm run check
npm test
```
