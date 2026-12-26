// The two languages the app speaks. Anything else falls back to English.
export type Lang = 'it' | 'en';

/** 'it' when the first tag of an Accept-Language header is Italian (it, it-IT, it-CH…), otherwise 'en'. */
export function pickLang(header: string | undefined): Lang {
  const first = (header ?? '').split(',')[0]!.trim().toLowerCase();
  return first.startsWith('it') ? 'it' : 'en';
}

/** A stored `language` setting, read back; missing or unknown means English. */
export const asLang = (value: string | undefined): Lang => (value === 'it' ? 'it' : 'en');

export const LANGUAGE_NAME: Record<Lang, string> = { it: 'Italian', en: 'English' };

// Fixed texts the server writes itself. {name} placeholders are filled by t().
const MESSAGES = {
  tooLarge: { it: 'Richiesta troppo grande', en: 'Request too large' },
  badJson: { it: 'JSON non valido', en: 'Invalid JSON' },
  noAgent: { it: 'Assistente non disponibile', en: 'Assistant not available' },
  personalNoDelete: { it: "Su un'installazione personale l'account non si elimina dall'app.", en: "On a personal install the account can't be deleted from the app." },
  signInDeleteFailed: {
    it: "I tuoi dati sono stati cancellati, ma non sono riuscito a chiudere l'account di accesso. Riprova tra poco.",
    en: "Your data has been deleted, but I couldn't close your sign-in account. Please try again shortly.",
  },
  emptyChat: { it: 'Scrivi un messaggio o allega una foto', en: 'Write a message or attach a photo' },
  badImage: { it: 'Formato immagine non supportato', en: 'Unsupported image format' },
  photoOnly: { it: 'Ecco una foto del mio pasto.', en: 'Here is a photo of my meal.' },
  badQuizAnswer: { it: 'Domanda o risposta non valida', en: 'Invalid question or answer' },
  needPlan: { it: 'Prima serve un piano alimentare: chiedilo al coach.', en: 'You need an eating plan first: ask the coach for one.' },
  shoppingPrompt: {
    it: 'Prepara la lista della spesa per questa settimana a partire dal mio piano, con le quantità, e salvala con save_shopping_list.',
    en: "Prepare this week's shopping list from my plan, with quantities, and save it with save_shopping_list.",
  },
  itemNotFound: { it: 'Voce non trovata', en: 'Item not found' },
  unauthorized: { it: 'Accesso scaduto o non valido: entra di nuovo.', en: 'Your session has expired or is not valid: please sign in again.' },
  internal: { it: 'Errore interno, riprova.', en: 'Internal error, please try again.' },

  proposalNotPending: { it: 'La proposta #{id} non è in attesa.', en: 'Proposal #{id} is not pending.' },
  proposalRejected: { it: 'Proposta #{id} rifiutata.', en: 'Proposal #{id} rejected.' },
  proposalApproved: {
    it: 'Ho approvato la proposta #{id}: {summary}\nAggiorna il piano salvato con questa modifica e dimmi in breve cosa cambia.',
    en: 'I approved proposal #{id}: {summary}\nUpdate the saved plan with this change and tell me briefly what changes.',
  },

  notConfigured: {
    it: 'Il coach non è ancora configurato: manca o non è valida la chiave ANTHROPIC_API_KEY sul server.',
    en: 'The coach is not set up yet: the ANTHROPIC_API_KEY on the server is missing or not valid.',
  },
  paused: { it: 'Il coach è in pausa per manutenzione. Riprova più tardi.', en: 'The coach is paused for maintenance. Please try again later.' },
  userLimit: {
    it: 'Hai raggiunto il limite di utilizzo del coach per questo mese. Diario, quiz e notizie restano disponibili.',
    en: "You've reached this month's usage limit for the coach. The diary, quiz and news are still available.",
  },
  quotaMessages: {
    it: 'Hai usato tutti i {limit} messaggi di oggi con il coach. Domani ne hai di nuovo {limit}. Diario, quiz e notizie restano disponibili.',
    en: "You've used all {limit} of today's coach messages. You'll have {limit} more tomorrow. The diary, quiz and news are still available.",
  },
  quotaPhotos: {
    it: 'Hai già mandato le foto di oggi ({limit} al giorno). Puoi descrivermi il piatto a parole, oppure riprova domani.',
    en: "You've already sent today's photos ({limit} a day). You can describe the dish in words, or try again tomorrow.",
  },
  noReply: { it: 'Non ho ricevuto risposta dal modello.', en: 'I got no reply from the model.' },
  refusal: { it: 'Su questa richiesta non posso aiutarti. Prova a riformularla.', en: "I can't help with this request. Try rephrasing it." },
  truncated: { it: '(Risposta interrotta: troppo lunga.)', en: '(Reply cut off: too long.)' },
  done: { it: 'Fatto.', en: 'Done.' },
} satisfies Record<string, Record<Lang, string>>;

export type MessageKey = keyof typeof MESSAGES;

export function t(lang: Lang, key: MessageKey, vars: Record<string, string | number> = {}): string {
  return MESSAGES[key][lang].replace(/\{(\w+)\}/g, (whole, name: string) => (name in vars ? String(vars[name]) : whole));
}
