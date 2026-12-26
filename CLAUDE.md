# LipidPal

App per abbassare il colesterolo LDL con l'alimentazione: coach con Claude, diario dei pasti, esami, piano alimentare, spesa, quiz e notizie dalla ricerca. Non è un medico: niente diagnosi, target personali o consigli sui farmaci.

Questo file lo legge ogni sessione di Claude aperta su questa cartella. Contiene solo quello che non si ricava dal codice. Le regole di ciascuna parte sono in [app/CLAUDE.md](app/CLAUDE.md) e [server/CLAUDE.md](server/CLAUDE.md).

## Com'è fatto

| Cartella | Cosa | Dove gira |
|---|---|---|
| `app/` | App Expo (React Native) per Android | Sul telefono |
| `server/` | Backend Node 24 + Postgres: coach IA, dati per utente, accesso | Sulla VPS, in Docker |

L'app parla solo con il server, in HTTPS (`https://cuore.187-124-164-23.sslip.io`). Il server verifica chi sei, applica limiti e regole, e chiama Claude. L'accesso (Google, Apple, link via email) passa da Supabase, progetto `zidpaylycuakfxjmzdwh`, piano gratuito: i template email non si possono modificare.

## Come lavoriamo

- **GitHub è la fonte di verità:** repository privato `gianpmarc/lipidpal`, branch principale `main`. Su `main` va solo codice che funziona e che è stato rivisto.
- **Una modifica = un branch.** Ogni funzione o correzione si fa su un branch suo (es. `feat/promemoria-acqua`, `fix/tastiera-login`), in un worktree separato quando più sessioni lavorano insieme. Mai due sessioni sugli stessi file nella stessa cartella.
- **Chi scrive non rivede.** Prima di unire un branch in `main`, una sessione nuova lo rivede con la skill `code-reviewer`.
- **Commit e push solo quando il proprietario lo chiede.** Messaggi di commit in inglese, al presente, che spiegano il perché.
- **Prima di dire "fatto":** server → `npm run check` e `npm test` in `server/`; app → `npx tsc --noEmit` e `npx expo lint` in `app/`.
- **Stile del codice:** non usare prettier con le sue impostazioni predefinite (virgolette doppie, righe corte): il progetto usa apici singoli e righe lunghe. Imita lo stile del file che stai modificando.
- Il proprietario scrive in italiano: rispondi in italiano, semplice e senza gergo.

## Segreti

Mai nel codice, nei commit o in chat.
- `server/.env` e il `.env` sulla VPS: chiave Anthropic, `WEB_TOKEN`, `SUPABASE_SERVICE_ROLE_KEY`, password Postgres. Li inserisce il proprietario, non vanno stampati.
- `app/.env`: solo URL e chiave **pubblica** di Supabase (sono pubbliche per natura; le stesse sono in `app/eas.json`).
- Il Client Secret di Google sta solo nelle impostazioni di Supabase.

## Lavori aperti

- **Proprietario:** sulla VPS `OWNER_USER_ID` è l'account Supabase `29fb78bd-fd27-4f25-9329-ec64ce8c0b23` (dati spostati il 12/11/2026, backup in `~/lipidpal-backups`). Telegram non c'è più.
- **Prima del Play Store:** seguire il piano in [server/docs/piano-multiutente.md](server/docs/piano-multiutente.md).
