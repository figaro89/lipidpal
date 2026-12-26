# LipidPal

Un compagno per abbassare il colesterolo LDL con l'alimentazione: coach con Claude, diario dei pasti, esami, piano alimentare, spesa settimanale, quiz e notizie dalla ricerca.

| Cartella | Cosa contiene | Dove gira |
|---|---|---|
| [`server/`](server) | Backend Node + Postgres: coach IA, dati per utente, accesso Supabase | Sulla VPS, in Docker |
| [`app/`](app) | App Expo (React Native) per Android | Sul telefono |

L'app parla solo con il server, via HTTPS. Il server verifica chi sei, applica limiti e regole e chiama Claude. Il piano per arrivare al Play Store è in [server/docs/piano-multiutente.md](server/docs/piano-multiutente.md).

## Server

```bash
cd server
npm install
npm test
```

Configurazione, avvio con Docker e backup: [server/README.md](server/README.md).

Aggiornare la VPS (la cartella remota resta `~/diet-assistant`; il nome del progetto compose `diet-assistant` tiene i volumi dei dati, non cambiarlo):

```bash
rsync -az --exclude node_modules --exclude .env --exclude compose.override.yaml server/ vps:~/diet-assistant/
ssh vps 'cd ~/diet-assistant && DOCKER_CONFIG=$HOME/.docker-nod docker compose up -d --build'
```

## App

```bash
cd app
npm install
npx expo start
```

Prima copia `app/.env.example` in `app/.env` e inserisci URL e chiave pubblica del progetto Supabase. L'app si apre sulla schermata di accesso: Google, Apple o un link via email. Il link apre la pagina `/auth/callback` del server, che riporta nell'app: in Supabase → Authentication → URL Configuration → Redirect URLs aggiungi l'indirizzo del server seguito da `/**` (oggi `https://cuore.187-124-164-23.sslip.io/**`). Il server è già impostato nell'app (`EXPO_PUBLIC_API_URL` per cambiarlo).

Per spostare i dati dell'installazione personale sul tuo nuovo account (dopo il primo accesso):

```bash
ssh vps 'cd ~/diet-assistant && docker compose exec -T app node --disable-warning=ExperimentalWarning src/move-user.ts 00000000-0000-4000-8000-000000000001 <id-del-nuovo-account>'
```

Poi metti lo stesso id in `OWNER_USER_ID` nel `.env` della VPS, così il server riconosce quell'account come proprietario.
