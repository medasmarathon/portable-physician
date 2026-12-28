import type { Source, SourceKind } from './types';

const EUTILS = 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils';
const PUBMED_URL_RE = /^https?:\/\/(?:www\.)?(?:pubmed\.ncbi\.nlm\.nih\.gov|ncbi\.nlm\.nih\.gov\/pubmed)\/(\d+)/i;

/** One canonical spelling per source, so a citation can be matched to what was retrieved. */
export function normaliseRef(raw: string): string {
  const ref = raw.trim();
  const pmid = ref.match(/^(?:pmid)?\s*:?\s*(\d{4,9})$/i)?.[1] ?? ref.match(PUBMED_URL_RE)?.[1];
  if (pmid) return `PMID:${pmid}`;
  try {
    const url = new URL(ref);
    return `https://${url.host.toLowerCase().replace(/^www\./, '')}${url.pathname.replace(/\/+$/, '')}${url.search}`;
  } catch {
    return ref;
  }
}

const TRUSTED_HOSTS = [
  'nice.org.uk', 'nhs.uk', 'gov.uk', 'sign.ac.uk', 'cochrane.org', 'cochranelibrary.com', 'bmj.com', 'nejm.org',
  'thelancet.com', 'jamanetwork.com', 'acpjournals.org', 'ahajournals.org', 'heart.org', 'acc.org', 'escardio.org',
  'idsociety.org', 'thoracic.org', 'atsjournals.org', 'ersnet.org', 'diabetes.org', 'diabetesjournals.org',
  'ginasthma.org', 'goldcopd.org', 'kdigo.org', 'acog.org', 'rcog.org.uk', 'aap.org', 'uspreventiveservicestaskforce.org',
  'msdmanuals.com', 'merckmanuals.com', 'msf.org', 'rch.org.au', 'racgp.org.au', 'academic.oup.com', 'nature.com',
  'sciencedirect.com', 'springer.com', 'wiley.com', 'eular.org', 'rheumatology.org', 'gastro.org', 'easl.eu',
  'who.int', 'europa.eu', 'aafp.org', 'esmo.org', 'nccn.org', 'eurosurveillance.org',
];

/** Government health sites, guideline bodies and journals. Anything else cannot back a suggestion. */
export function isTrustedHost(url: string): boolean {
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return false;
  }
  if (/(?:^|\.)gov$|(?:^|\.)gov\.[a-z]{2}$/.test(host)) return true;
  return TRUSTED_HOSTS.some((t) => host === t || host.endsWith(`.${t}`));
}

export function webSource(url: string, title: string, year = ''): Source {
  const ref = normaliseRef(url);
  return {
    ref,
    title: title || ref,
    url,
    publisher: new URL(url).hostname.replace(/^www\./, ''),
    year,
    kind: 'web',
    abstract: '',
    status: 'retrieved',
  };
}

const decode = (xml: string) =>
  xml
    .replace(/<[^>]+>/g, '')
    .replace(/&#x([0-9a-f]+);/gi, (_m, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_m, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();

const ABSTRACT_LIMIT = 1800;
const RECENT_YEARS = 10;

/** Reads PubMed efetch XML. Retracted articles are dropped: they must never back a suggestion. */
export function parsePubmedXml(xml: string): Source[] {
  const sources: Source[] = [];
  for (const [article] of xml.matchAll(/<PubmedArticle>[\s\S]*?<\/PubmedArticle>/g)) {
    const first = (tag: string) => decode(article.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`))?.[1] ?? '');
    const pmid = first('PMID');
    const title = first('ArticleTitle');
    const types = [...article.matchAll(/<PublicationType(?:\s[^>]*)?>([\s\S]*?)<\/PublicationType>/g)].map((m) => decode(m[1]!));
    if (!pmid || !title || types.some((t) => /^retract(?:ed|ion)/i.test(t))) continue;
    const abstract = [...article.matchAll(/<AbstractText(\s[^>]*)?>([\s\S]*?)<\/AbstractText>/g)]
      .map((m) => {
        const label = m[1]?.match(/Label="([^"]+)"/)?.[1];
        return label ? `${decode(label)}: ${decode(m[2]!)}` : decode(m[2]!);
      })
      .join(' ');
    const date = article.match(/<PubDate>([\s\S]*?)<\/PubDate>/)?.[1] ?? '';
    sources.push({
      ref: `PMID:${pmid}`,
      title,
      url: `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`,
      publisher: first('ISOAbbreviation') || first('Title'),
      year: date.match(/\b(?:19|20)\d{2}\b/)?.[0] ?? '',
      kind: sourceKind(types),
      abstract: abstract.length > ABSTRACT_LIMIT ? `${abstract.slice(0, ABSTRACT_LIMIT)} [abstract shortened]` : abstract,
      status: 'retrieved',
    });
  }
  return sources;
}

function sourceKind(types: string[]): SourceKind {
  const has = (re: RegExp) => types.some((t) => re.test(t));
  if (has(/guideline|consensus development/i)) return 'guideline';
  if (has(/systematic review|meta-analysis/i)) return 'review';
  if (has(/clinical trial|randomized/i)) return 'trial';
  return 'article';
}

export const SEARCH_FILTERS = ['guideline', 'systematic_review', 'trial', 'any'] as const;
export type SearchFilter = (typeof SEARCH_FILTERS)[number];

const FILTER_TERMS: Record<SearchFilter, string> = {
  guideline: '(practice guideline[pt] OR guideline[pt] OR consensus development conference[pt])',
  systematic_review: '(systematic review[pt] OR meta-analysis[pt])',
  trial: '(clinical trial[pt])',
  any: '',
};

export type Fetcher = (url: string, init?: { method?: string; headers?: Record<string, string>; body?: string; signal?: AbortSignal }) => Promise<Response>;

export class EvidenceUnavailableError extends Error {}

/**
 * PubMed through NCBI E-utilities. Only search terms written by the AI are
 * sent; the prompt forbids patient identifiers in them.
 */
export class PubMed {
  private queue: Promise<unknown> = Promise.resolve();

  /** NCBI allows 3 requests a second without a key. */
  constructor(
    private readonly fetcher: Fetcher,
    private readonly gapMs = 350,
  ) {}

  private request(path: string, params: Record<string, string>, signal?: AbortSignal): Promise<string> {
    const run = async () => {
      // POST, because phones keep GET addresses in an unencrypted cache and search terms come from the case.
      const init = {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ db: 'pubmed', ...params }).toString(),
        signal,
      };
      for (let attempt = 0; ; attempt++) {
        signal?.throwIfAborted?.();
        const response = await this.fetcher(`${EUTILS}/${path}`, init).catch((error: unknown) => {
          if (signal?.aborted) throw error;
          return null;
        });
        if (response?.ok) return response.text();
        if (attempt >= 2) throw new EvidenceUnavailableError(`PubMed is not reachable (${response?.status ?? 'network error'}).`);
        await new Promise((r) => setTimeout(r, this.gapMs * 2 ** (attempt + 1)));
      }
    };
    const result = this.queue.then(run, run);
    this.queue = result.catch(() => {}).then(() => new Promise((r) => setTimeout(r, this.gapMs)));
    return result;
  }

  /** Recent work first: PubMed's relevance order often puts superseded guidelines on top. */
  async search(query: string, filter: SearchFilter, signal?: AbortSignal): Promise<Source[]> {
    const term = FILTER_TERMS[filter] ? `(${query}) AND ${FILTER_TERMS[filter]}` : query;
    const since = new Date().getFullYear() - RECENT_YEARS;
    const recent = await this.searchIds(`(${term}) AND ${since}:3000[dp]`, signal);
    const ids = recent.length ? recent : await this.searchIds(term, signal);
    return ids.length ? this.fetchByIds(ids, signal) : [];
  }

  private async searchIds(term: string, signal?: AbortSignal): Promise<string[]> {
    const body = await this.request('esearch.fcgi', { retmode: 'json', retmax: '6', sort: 'relevance', term }, signal);
    return (JSON.parse(body) as { esearchresult?: { idlist?: string[] } }).esearchresult?.idlist ?? [];
  }

  async fetchByIds(ids: string[], signal?: AbortSignal): Promise<Source[]> {
    return parsePubmedXml(await this.request('efetch.fcgi', { retmode: 'xml', rettype: 'abstract', id: ids.join(',') }, signal));
  }
}

/** Every source actually retrieved in a run. Citations are only accepted from here. */
export class SourceRegistry {
  private readonly sources = new Map<string, Source>();

  constructor(initial: Source[] = []) {
    initial.forEach((s) => this.add(s));
  }
  add(source: Source) {
    this.sources.set(normaliseRef(source.ref), source);
  }
  get(ref: string): Source | undefined {
    return this.sources.get(normaliseRef(ref));
  }
}

/** Loose title comparison, to catch a real article number attached to the wrong article. */
export function titlesMatch(claimed: string, actual: string): boolean {
  const words = (s: string) => new Set(s.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? []);
  const a = words(claimed);
  const b = words(actual);
  if (!a.size || !b.size) return false;
  const shared = [...a].filter((w) => b.has(w)).length;
  return shared / Math.min(a.size, b.size) >= 0.6;
}
