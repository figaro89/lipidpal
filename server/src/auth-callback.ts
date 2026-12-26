import type { Lang } from './i18n.ts';

// The sign-in email link lands here, on HTTPS, and this page hands the session to the app.
// Android browsers often show a blank page when a server redirect goes straight to an app
// scheme (lipidpal://, exp://); a page that navigates there itself, plus a button to tap, works.
// The session travels in the #fragment, which browsers never send to this server.

const TEXT = {
  it: {
    title: 'Apri LipidPal',
    lead: "Ti sto riportando nell'app…",
    button: 'Apri LipidPal',
    hint: "Se l'app non si apre da sola, tocca il pulsante. Questo link va aperto dal telefono su cui usi LipidPal.",
    invalid: "Questo link non contiene un accesso valido. Torna nell'app e chiedine uno nuovo.",
  },
  en: {
    title: 'Open LipidPal',
    lead: 'Taking you back to the app…',
    button: 'Open LipidPal',
    hint: "If the app doesn't open by itself, tap the button. Open this link on the phone where you use LipidPal.",
    invalid: "This link doesn't contain a valid sign-in. Go back to the app and ask for a new one.",
  },
} as const;

export function authCallbackPage(lang: Lang): string {
  const t = TEXT[lang];
  return `<!doctype html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${t.title}</title>
<style>
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#FFF8F2;color:#2D2A32;font:16px/1.5 system-ui,sans-serif}
@media (prefers-color-scheme:dark){body{background:#1B1820;color:#F5EFEA}}
main{max-width:360px;padding:24px;text-align:center}
.heart{font-size:64px}
a.button{display:block;margin:24px 0 12px;padding:16px;border-radius:999px;background:#FF6B6B;color:#fff;font-weight:700;text-decoration:none}
p.hint{opacity:.7;font-size:14px}
</style></head>
<body><main>
<div class="heart">❤️</div>
<h1>${t.title}</h1>
<p id="lead">${t.lead}</p>
<a id="open" class="button" href="lipidpal://">${t.button}</a>
<p class="hint">${t.hint}</p>
</main>
<script>
(function () {
  // Only ever hand the session to the app: never to a web address taken from the link.
  var to = new URLSearchParams(location.search).get('to') || '';
  var target = /^(lipidpal|exp):\\/\\/[^#\\s]*$/.test(to) ? to : 'lipidpal://';
  var hash = location.hash;
  var open = document.getElementById('open');
  if (!/(access_token|code|error)=/.test(hash + location.search)) {
    document.getElementById('lead').textContent = ${JSON.stringify(t.invalid)};
    open.style.display = 'none';
    return;
  }
  var code = new URLSearchParams(location.search).get('code');
  var url = (code ? target + (target.indexOf('?') < 0 ? '?' : '&') + 'code=' + encodeURIComponent(code) : target) + hash;
  open.href = url;
  location.replace(url);
})();
</script>
</body></html>`;
}
