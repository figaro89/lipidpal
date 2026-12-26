import { searchLiterature, type Article } from './literature.ts';
import type { Lang } from './i18n.ts';

// Both sides must appear in the title, otherwise recent but unrelated papers crowd the feed.
const HEART = ['cholesterol', 'LDL', 'dyslipidemia', 'dyslipidaemia', '"lipid profile"', 'cardiovascular', '"heart disease"', 'coronary'];
const FOOD = ['diet', 'dietary', 'nutrition', 'food', 'foods', 'eating', 'fiber', 'fibre', 'sterols', 'nuts', 'mediterranean'];
export const NEWS_QUERY = `(${HEART.map((t) => `TITLE:${t}`).join(' OR ')}) AND (${FOOD.map((t) => `TITLE:${t}`).join(' OR ')})`;
const TTL_MS = 6 * 60 * 60 * 1000;

/** Official sources worth opening directly, per app language; the app shows them as fixed cards. */
export const TRUSTED_SITES: Record<Lang, { name: string; url: string }[]> = {
  it: [
    { name: 'ESC – European Society of Cardiology', url: 'https://www.escardio.org/The-ESC/Press-Office/Press-releases' },
    { name: 'American Heart Association – News', url: 'https://newsroom.heart.org/news' },
    { name: 'ISS – Malattie cardiovascolari', url: 'https://www.epicentro.iss.it/cardiovascolare/' },
    { name: 'Ministero della Salute – Alimentazione', url: 'https://www.salute.gov.it/portale/temi/p2_4.jsp?area=Alimentazione' },
    { name: 'Fondazione Italiana per il Cuore', url: 'https://www.fondazionecuore.it' },
  ],
  en: [
    { name: 'ESC – European Society of Cardiology', url: 'https://www.escardio.org/The-ESC/Press-Office/Press-releases' },
    { name: 'American Heart Association – Newsroom', url: 'https://newsroom.heart.org/news' },
    { name: 'NHLBI – Blood cholesterol', url: 'https://www.nhlbi.nih.gov/health/blood-cholesterol' },
    { name: 'British Heart Foundation – High cholesterol', url: 'https://www.bhf.org.uk/informationsupport/risk-factors/high-cholesterol' },
    { name: 'WHO – Cardiovascular diseases', url: 'https://www.who.int/news-room/fact-sheets/detail/cardiovascular-diseases-(cvds)' },
  ],
};

const uniqueByTitle = (items: Article[]) => {
  const seen = new Set<string>();
  return items.filter((a) => {
    const key = a.title.toLowerCase().replace(/\W+/g, ' ').trim();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

export function createNewsFeed(fetchImpl: typeof fetch = fetch, now = () => Date.now()) {
  let cache: { at: number; items: Article[] } | undefined;
  let pending: Promise<Article[]> | undefined;

  async function refresh(): Promise<Article[]> {
    const since = new Date(now() - 120 * 86_400_000).toISOString().slice(0, 10);
    const items = uniqueByTitle(await searchLiterature(NEWS_QUERY, { since, strongOnly: true, limit: 15, timeoutMs: 60_000 }, fetchImpl));
    cache = { at: now(), items };
    return items;
  }

  return async function latest(): Promise<Article[]> {
    if (cache && now() - cache.at < TTL_MS) return cache.items;
    // Europe PMC can take many seconds: share one request between concurrent callers.
    pending ??= refresh().finally(() => (pending = undefined));
    try {
      return await pending;
    } catch (error) {
      if (!cache) throw error;
      console.error('news refresh failed, serving cache', error);
      return cache.items;
    }
  };
}
