# App LipidPal (Expo)

@AGENTS.md

## Cosa sapere

- **Expo SDK 58**, Expo Router (le schermate sono in `src/app/`), React Compiler attivo. Nome `LipidPal`, pacchetto Android e iOS `app.lipidpal`, indirizzo dell'app `lipidpal://`.
- **Dipendenze:** sempre `npx expo install <pacchetto>`, mai `npm install <pacchetto>`.
- **Lingua:** ogni testo visibile passa da `src/lib/i18n.ts` (`t.…`), in inglese e italiano. Segue la lingua del telefono; se non è italiano, inglese. Un testo nuovo va aggiunto in entrambe le lingue.
- **Server:** `src/lib/api.ts` manda il token di Supabase e la lingua (`accept-language`). Con una risposta 401 l'app esce dall'account.
- **Accesso:** `src/lib/supabase.ts`. Google e il link via email tornano nell'app passando dalla pagina HTTPS del server `/auth/callback`, perché i browser Android restano bianchi se reindirizzati direttamente a `lipidpal://`. In Expo Go il ritorno nell'app non funziona bene: l'accesso si prova sull'APK.
- **Catalogo dei cibi:** `src/catalog/` (regola dei colori, punteggio, pasti) e `src/catalog/data/`. Non importa nulla di React Native né l'alias `@/`, così `npm test` lo prova con Node. Il colore di un cibo non si scrive mai a mano: esce da `color.ts`, spiegato in `docs/regola-colori.md`. `data/foods.ts` è generato da `scripts/build-foods.py`: per aggiungere un alimento si aggiunge una riga lì e si rilancia lo script. Dopo ogni modifica al catalogo, `node scripts/list-catalog.ts` riscrive l'elenco leggibile in `docs/catalogo.md`.
- **Tastiera:** `react-native-keyboard-controller`. Le schermate con `Screen` (in `src/components/ui.tsx`) scorrono da sole sopra la tastiera; la barra delle schede si nasconde mentre si scrive.
- **Chat del coach:** è una `FlatList` capovolta (`inverted`). Non metterci dentro contenuti "a lista vuota": vengono disegnati capovolti.

## Costruire l'APK (sul Mac, senza code di attesa)

Serve Java 17 (`brew install openjdk@17`) e l'Android SDK in `~/Library/Android/sdk`. Ci vogliono circa 8 minuti:

```bash
cd app
export JAVA_HOME=/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home ANDROID_HOME=$HOME/Library/Android/sdk
npx eas-cli build --platform android --profile preview --local --non-interactive --output dist/lipidpal-preview.apk
```

Il file finisce in `app/dist/`, che non va su git. Il profilo `production` di `eas.json` produce il pacchetto `.aab` per il Play Store.
