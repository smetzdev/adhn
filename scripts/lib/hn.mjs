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

/**
 * Rule-based signal for "are the comments worth reading?", independent of the AI:
 * many different people AND real back-and-forth (deep reply chains).
 * Uses the Algolia HN API, which returns the whole comment tree in one request.
 */
export async function getThreadStats(id) {
  try {
    const res = await fetch(`https://hn.algolia.com/api/v1/items/${id}`, {
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return null;
    const root = await res.json();
    const authors = new Set();
    let maxDepth = 0;
    const walk = (node, depth) => {
      for (const child of node.children ?? []) {
        if (child.author) authors.add(child.author);
        maxDepth = Math.max(maxDepth, depth);
        walk(child, depth + 1);
      }
    };
    walk(root, 1);
    return { authors: authors.size, maxDepth };
  } catch {
    return null;
  }
}

export const isLively = (stats) => !!stats && stats.authors >= 15 && stats.maxDepth >= 4;
