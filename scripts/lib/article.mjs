// Fetches a linked article and extracts its main text with Readability.
import { Readability } from '@mozilla/readability';
import { parseHTML } from 'linkedom';
import { countWords } from './text.mjs';

const MAX_BYTES = 3_000_000;
const USER_AGENT = 'Mozilla/5.0 (compatible; ADHN/1.0; +https://github.com/smetzdev/adhn)';

/** Returns { text, words } or null if the page could not be read. */
export async function fetchArticle(url) {
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,application/xhtml+xml' },
      redirect: 'follow',
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return null;
    if (!(res.headers.get('content-type') ?? '').includes('html')) return null;
    const html = await res.text();
    if (html.length > MAX_BYTES) return null;

    const { document } = parseHTML(html);
    const article = new Readability(document).parse();
    const text = article?.textContent?.replace(/\s+/g, ' ').trim();
    if (!text || text.length < 200) return null;
    return { text, words: countWords(text) };
  } catch {
    return null;
  }
}
