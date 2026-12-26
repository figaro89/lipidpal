// Europe PMC covers PubMed/MEDLINE plus Cochrane reviews and preprints, as structured JSON.
const ENDPOINT = 'https://www.ebi.ac.uk/europepmc/webservices/rest/search';

const STRONG_TYPES = '(PUB_TYPE:"meta-analysis" OR PUB_TYPE:"systematic review" OR PUB_TYPE:"randomized controlled trial" OR PUB_TYPE:"practice guideline")';

export interface Article {
  title: string;
  url: string;
  published: string | null;
  journal: string | null;
  pub_types: string[];
  abstract: string;
}

const stripTags = (s: string) => s.replace(/<[^>]+>/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

export function buildQuery(query: string, since: string | undefined, strongOnly: boolean): string {
  const parts = [`(${query})`];
  if (since) parts.push(`FIRST_PDATE:[${since} TO 3000-12-31]`);
  if (strongOnly) parts.push(STRONG_TYPES);
  return parts.join(' AND ');
}

export async function searchLiterature(query: string, opts: { since?: string; strongOnly?: boolean; limit?: number; timeoutMs?: number } = {}, fetchImpl = fetch): Promise<Article[]> {
  const params = new URLSearchParams({
    query: buildQuery(query, opts.since, opts.strongOnly ?? true),
    format: 'json',
    resultType: 'core',
    pageSize: String(Math.min(opts.limit ?? 8, 15)),
    sort: 'FIRST_PDATE_D desc',
  });
  const res = await fetchImpl(`${ENDPOINT}?${params}`, { signal: AbortSignal.timeout(opts.timeoutMs ?? 30_000) });
  if (!res.ok) throw new Error(`Europe PMC returned ${res.status}`);
  const data = (await res.json()) as { resultList?: { result?: Record<string, any>[] } };
  return (data.resultList?.result ?? []).map((r) => ({
    title: stripTags(String(r.title ?? '')),
    url: r.doi ? `https://doi.org/${r.doi}` : `https://europepmc.org/article/${r.source}/${r.id}`,
    published: r.firstPublicationDate ?? null,
    journal: r.journalInfo?.journal?.title ?? null,
    pub_types: r.pubTypeList?.pubType ?? [],
    abstract: stripTags(String(r.abstractText ?? '')).slice(0, 1800),
  }));
}
