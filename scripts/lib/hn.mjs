// Hacker News API helpers.
import { htmlToText } from './text.mjs';

const API = 'https://hacker-news.firebaseio.com/v0';

async function getJson(path, tries = 3) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(`${API}/${path}.json`, { signal: AbortSignal.timeout(10_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      if (attempt >= tries) throw new Error(`Failed to fetch ${path}: ${err.message}`);
      await new Promise((r) => setTimeout(r, 500 * attempt));
    }
  }
}

const itemCache = new Map();
export function getItem(id) {
  if (!itemCache.has(id)) itemCache.set(id, getJson(`item/${id}`).catch(() => null));
  return itemCache.get(id);
}

export const getStoryIds = (endpoint) => getJson(endpoint);

export const isAlive = (item) => item && !item.deleted && !item.dead;

/**
 * Returns the top-level comments as plain text, in HN's ranking order,
 * shortened so the whole block stays below maxChars.
 */
export async function getTopComments(item, { count = 12, perComment = 600, maxChars = 4000 } = {}) {
  const kids = (item.kids ?? []).slice(0, count);
  const comments = (await Promise.all(kids.map(getItem))).filter((c) => isAlive(c) && c.text);
  let out = '';
  for (const c of comments) {
    let text = htmlToText(c.text);
    if (text.length > perComment) text = `${text.slice(0, perComment)}…`;
    const line = `- ${text.replace(/\s+/g, ' ')}\n`;
    if (out.length + line.length > maxChars) break;
    out += line;
  }
  return out;
}
