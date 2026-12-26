# Server LipidPal

La descrizione completa (parti, garanzie, configurazione) è in [README.md](README.md). Qui ci sono solo le regole per lavorarci.

## Regole del codice

- **Node 24 con i tipi TypeScript eseguiti direttamente** (niente compilazione). Quindi non si possono usare `enum` né i "parameter properties" nei costruttori (`erasableSyntaxOnly`).
- **Ognuno vede solo i suoi dati.** L'utente arriva solo dal token verificato (`src/auth.ts`), mai dal corpo della richiesta o dal modello. Ogni dato personale si legge e si scrive solo attraverso `db.user(id)` in `src/db.ts`. Una tabella personale nuova va aggiunta a `USER_TABLES`.
- **Un endpoint nuovo** va aggiunto al test di isolamento in `test/app.test.ts`, quello con due utenti (Alice e Bob).
- **Testi per l'utente** in italiano e inglese, in `src/i18n.ts`.
- I test usano PGlite (Postgres in memoria): niente database esterno. `npm test` è lento, qualche minuto.

## La VPS

- Alias SSH: `vps`. Cartella: `~/diet-assistant`. L'app è dietro Traefik (Coolify) su `https://cuore.187-124-164-23.sslip.io`, con le etichette in `compose.override.yaml`, che esiste solo sulla VPS.
- **Il progetto compose si chiama `diet-assistant` e non va rinominato:** è il nome che tiene i volumi con i dati (`pg-data`, `diet-data`).
- Docker sulla VPS vuole `DOCKER_CONFIG=$HOME/.docker-nod`.

Aggiornare il server (dalla cartella principale del repository, solo con il via libera del proprietario):

```bash
rsync -az --exclude node_modules --exclude .env --exclude compose.override.yaml server/ vps:~/diet-assistant/
ssh vps 'cd ~/diet-assistant && DOCKER_CONFIG=$HOME/.docker-nod docker compose up -d --build'
```

Spostare i dati da un utente a un altro (per esempio dall'utente personale `00000000-0000-4000-8000-000000000001` all'account Supabase del proprietario):

```bash
ssh vps 'cd ~/diet-assistant && docker compose exec -T app node --disable-warning=ExperimentalWarning src/move-user.ts <da> <a>'
```

Backup del database:

```bash
ssh vps 'cd ~/diet-assistant && docker compose exec -T db pg_dump -U diet -d diet --format=custom' > diet-backup.dump
```
